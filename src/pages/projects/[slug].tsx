import { TransitionLink as Link } from '@/components/TransitionLink'
import { projects, type Project } from '@/content'
import { Arrow } from '@/components/Structure'
import { ProjectArt } from '@/components/ProjectArt'

export function getStaticPaths() {
  return { paths: projects.map(({ slug }) => ({ params: { slug } })), fallback: false }
}

export function getStaticProps({ params }: { params: { slug: string } }) {
  const index = projects.findIndex((project) => project.slug === params.slug)
  return { props: { project: projects[index], index } }
}

export default function Study({ project, index }: { project: Project; index: number }) {
  const next = projects[(index + 1) % projects.length]
  return (
    <article className="wrap study">
      <Link className="back" href="/#work">
        <Arrow angle={180} /> All work
      </Link>
      <div className="eyebrow">
        0{index + 1} / {project.category}
      </div>
      <h1 data-wave-ink>
        {project.title}
        <span>.</span>
      </h1>
      {project.subtitle && <h2 data-wave-ink>{project.subtitle}</h2>}
      <div className="studyIntro">
        <p>{project.summary}</p>
        <div className="actions">
          {project.demo && (
            <a className="pill blue" href={project.demo.href}>
              {project.demo.label}
              <Arrow />
            </a>
          )}
          {project.repo && (
            <a className="pill" href={project.repo}>
              Repository
              <Arrow />
            </a>
          )}
        </div>
      </div>
      <ProjectArt project={project} detail />
      <div className="split">
        <div>
          {project.tools.map((tool) => (
            <div key={tool} className="tool">
              {tool}
            </div>
          ))}
        </div>
        <div>
          {project.credit && <p className="credit">{project.credit}</p>}
          {project.sections.map(([heading, text]) => (
            <div className="chapter" key={heading} data-reveal>
              <h3 data-wave-ink>{heading}</h3>
              <p className="bodyCopy">{text}</p>
            </div>
          ))}
        </div>
      </div>
      <Link href={'/projects/' + next.slug + '/'} className="next">
        <div>
          Next project<h2 data-wave-ink>{next.title}</h2>
        </div>
        <Arrow size={46} />
      </Link>
    </article>
  )
}
