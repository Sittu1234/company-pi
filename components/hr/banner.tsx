export function SectionBanner({ title, subtitle }: { title: string; subtitle?: string }) {
  return (
    <div className="rounded-3xl bg-gradient-to-r from-[#1d4f92] via-[#3b82c4] to-[#9ec9ef] px-6 py-5 text-white shadow-sm">
      <h1 className="text-2xl font-bold tracking-tight">{title}</h1>
      {subtitle && <p className="mt-1 max-w-2xl text-sm text-sky-50">{subtitle}</p>}
    </div>
  );
}
