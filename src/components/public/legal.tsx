import { PageHero } from './section'

export function LegalPage({ title, updated, sections }: { title: string; updated: string; sections: { h: string; p: string[] }[] }) {
  return (
    <>
      <PageHero crumb={title} title={title} description={`Last updated ${updated}. Sample text — replace with the clinic’s reviewed policy before launch.`} />
      <section className="container-page grid gap-10 pb-24 lg:grid-cols-[220px_1fr]">
        <nav className="hidden h-fit space-y-1 text-sm lg:sticky lg:top-24 lg:block" aria-label="On this page">
          {sections.map((s, i) => (
            <a key={s.h} href={`#s${i}`} className="block rounded-lg px-3 py-1.5 text-ink-600 hover:bg-white hover:text-ink-950">
              {s.h}
            </a>
          ))}
        </nav>
        <article className="max-w-3xl space-y-10 rounded-[2rem] bg-white p-7 ring-1 ring-ink-200/70 sm:p-12">
          {sections.map((s, i) => (
            <section key={s.h} id={`s${i}`} className="scroll-mt-28">
              <h2 className="text-xl font-semibold tracking-tight text-ink-950">{s.h}</h2>
              {s.p.map((p, j) => (
                <p key={j} className="mt-3 leading-relaxed text-ink-600">
                  {p}
                </p>
              ))}
            </section>
          ))}
        </article>
      </section>
    </>
  )
}
