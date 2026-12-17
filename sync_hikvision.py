#!/usr/bin/env python3
"""
Sync Hikvision attendance events to Supabase.
Run from a machine on the school network that can reach 10.10.50.12.
Usage: python3 sync_hikvision.py [start_date] [end_date]
  e.g. python3 sync_hikvision.py 2026-09-01 2026-12-16
"""
import sys, json, requests
from requests.auth import HTTPDigestAuth
from datetime import datetime, timedelta

# --- Config ---
HIK_IP = "10.10.50.12"
HIK_USER = "admin"
HIK_PASS = "Vasco2025"
SUPABASE_URL = "https://jguyibebygpjettwvhcx.supabase.co"
SUPABASE_KEY = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImpndXlpYmVieWdwamV0dHd2aGN4Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODc4NDM3ODMsImV4cCI6MjEwMzQxOTc4M30.fPx6MMcGH1Acw73MFRqrmpMgiGDg8zOmC0lFlX-lwis"

def fetch_events(start, end):
    """Fetch all events from Hikvision, paginating 30 at a time."""
    url = f"http://{HIK_IP}/ISAPI/AccessControl/AcsEvent?format=json"
    auth = HTTPDigestAuth(HIK_USER, HIK_PASS)
    all_events = []
    pos = 0
    page_size = 30
    while True:
        body = {
            "AcsEventCond": {
                "searchID": "sync",
                "searchResultPosition": pos,
                "maxResults": page_size,
                "major": 0,
                "minor": 0,
                "startTime": f"{start}T00:00:00",
                "endTime": f"{end}T23:59:59"
            }
        }
        r = requests.post(url, json=body, auth=auth, timeout=20)
        r.raise_for_status()
        data = r.json().get("AcsEvent", {})
        total = data.get("totalMatches", 0)
        events = data.get("InfoList", [])
        if not events:
            break
        all_events.extend(events)
        print(f"  Descargados {len(all_events)}/{total} eventos...", end="\r")
        pos += page_size
        if pos >= total:
            break
    print(f"  Total descargados: {len(all_events)} eventos      ")
    return all_events

def get_employee_map():
    """Get mapping of hikvision_employee_id -> supabase UUID."""
    url = f"{SUPABASE_URL}/rest/v1/checador_empleados?select=id,hikvision_employee_id&hikvision_employee_id=not.is.null"
    headers = {"apikey": SUPABASE_KEY, "Authorization": f"Bearer {SUPABASE_KEY}"}
    r = requests.get(url, headers=headers, timeout=10)
    r.raise_for_status()
    emp_map = {}
    for emp in r.json():
        hik_id = emp.get("hikvision_employee_id")
        if hik_id:
            emp_map[str(hik_id)] = emp["id"]
    return emp_map

def parse_verify_mode(mode):
    if mode in [1, "1"]: return "facial"
    if mode in [4, "4"]: return "huella"
    if mode in [2, "2"]: return "tarjeta"
    return "otro"

def sync_to_supabase(events, emp_map):
    """Upsert events into checador_registros."""
    headers = {
        "apikey": SUPABASE_KEY,
        "Authorization": f"Bearer {SUPABASE_KEY}",
        "Content-Type": "application/json",
        "Prefer": "resolution=merge-duplicates"
    }
    registros = []
    sin_mapear = set()
    for ev in events:
        emp_no = str(ev.get("employeeNoString", ev.get("employeeNo", "")))
        if not emp_no or emp_no not in emp_map:
            sin_mapear.add(emp_no)
            continue
        time_str = ev.get("time", "")
        if not time_str:
            continue
        # Parse: "2026-12-16T08:30:45-06:00" or "2026-12-16T08:30:45"
        dt = time_str[:19].replace("T", " ")
        fecha = dt[:10]
        hora = dt[11:]
        registros.append({
            "empleado_id": emp_map[emp_no],
            "fecha": fecha,
            "hora": hora,
            "metodo_verificacion": parse_verify_mode(ev.get("currentVerifyMode", "")),
            "dispositivo": "DS-K1T320MFWX-B",
            "datos_raw": json.dumps({"employeeNo": emp_no, "eventType": ev.get("eventType", "")})
        })
    
    # Upsert in batches of 500
    nuevos = 0
    url = f"{SUPABASE_URL}/rest/v1/checador_registros"
    batch_size = 500
    for i in range(0, len(registros), batch_size):
        batch = registros[i:i+batch_size]
        r = requests.post(url, json=batch, headers=headers, timeout=30)
        if r.status_code in [200, 201]:
            nuevos += len(batch)
        else:
            print(f"  Error batch {i}: {r.status_code} {r.text[:200]}")
        print(f"  Insertados {min(i+batch_size, len(registros))}/{len(registros)}...", end="\r")
    
    print(f"\n--- Resultado ---")
    print(f"  Eventos totales: {len(events)}")
    print(f"  Registros procesados: {len(registros)}")
    print(f"  Sin mapear: {len(sin_mapear)} empleados ({', '.join(list(sin_mapear)[:5])})")
    
    # Log sync
    log_url = f"{SUPABASE_URL}/rest/v1/checador_sync_log"
    log_headers = {**headers}
    del log_headers["Prefer"]
    requests.post(log_url, json={
        "tipo": "script_mac",
        "registros_nuevos": len(registros),
        "registros_duplicados": len(events) - len(registros),
        "errores": 0,
        "detalles": {"startDate": start_date, "endDate": end_date, "totalEvents": len(events)}
    }, headers=log_headers, timeout=10)

if __name__ == "__main__":
    if len(sys.argv) >= 3:
        start_date = sys.argv[1]
        end_date = sys.argv[2]
    else:
        end_date = datetime.now().strftime("%Y-%m-%d")
        start_date = (datetime.now() - timedelta(days=90)).strftime("%Y-%m-%d")
    
    print(f"=== Sincronización Hikvision → Supabase ===")
    print(f"Rango: {start_date} a {end_date}")
    print(f"Dispositivo: {HIK_IP}")
    print()
    
    print("1. Obteniendo mapa de empleados...")
    emp_map = get_employee_map()
    print(f"   {len(emp_map)} empleados mapeados")
    
    print("2. Descargando eventos del Hikvision...")
    events = fetch_events(start_date, end_date)
    
    if not events:
        print("   No se encontraron eventos en este rango.")
        sys.exit(0)
    
    print("3. Insertando en Supabase...")
    sync_to_supabase(events, emp_map)
    print("\n¡Listo! Revisa los registros en Mnemósine.")
