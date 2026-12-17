import Image from "next/image";

export default function LoadingScreen() {
  return (
    <div className="flex flex-col items-center justify-center min-h-[60vh] animate-fade-in">
      <div className="relative">
        {/* Spinning ring */}
        <div className="w-20 h-20 border-4 border-primary-200 dark:border-primary-800 border-t-primary-600 dark:border-t-primary-400 rounded-full animate-spin" />
        {/* Logo centered inside */}
        <div className="absolute inset-0 flex items-center justify-center">
          <Image
            src="/logo-idv.png"
            alt="Cargando..."
            width={40}
            height={40}
            className="rounded-full"
            priority
          />
        </div>
      </div>
      <p className="mt-4 text-sm text-slate-400 dark:text-slate-500 animate-pulse">
        Cargando...
      </p>
    </div>
  );
}
