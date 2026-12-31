import { TransitionLink as Link } from '@/components/TransitionLink'
import Image from 'next/image'
import { asset, profile, projects, skills } from '@/content'
import { Arrow, Resume } from '@/components/Structure'
import { ProjectArt } from '@/components/ProjectArt'
import { Closing } from '@/components/Closing'
import Hero from '@/components/Hero'

function Label({ children }: { children: string }) {
  return (
    <div className="eyebrow">
      <i />
      {children}
    </div>
  )
}

function SectionTitle({ children }: { children: string }) {
  const words = children.split(' ')
  return (
    <h2 data-wave-ink data-assemble aria-label={children + '.'}>
      {words.map((word, index) => (
        <span key={index} aria-hidden="true">
          {index > 0 && ' '}
          <span className="word">
            {word}
            {index === words.length - 1 && <span>.</span>}
          </span>
        </span>
      ))}
    </h2>
  )
}

export default function Home() {
  return (
    <>
      <Hero />
      <div className="wrap">
        <section className="split" id="about">
          <div>
            <Label>01 / About</Label>
            {profile.portrait && (
              <Image
                src={asset(profile.portrait)}
                alt={profile.name}
                className="portrait"
                width={900}
                height={1950}
              />
            )}
          </div>
          <div>
            <h2 data-wave-ink data-assemble className="bio" aria-label={profile.bio}>
              {profile.bio.split(' ').map((word, i) => (
                <span aria-hidden="true" key={i}>
                  <span className="word">{word}</span>{' '}
                </span>
              ))}
            </h2>
            <p data-reveal className="bodyCopy">
              {profile.story}
            </p>
          </div>
        </section>
        <section id="work">
          <Label>02 / Work</Label>
          <SectionTitle>Selected work</SectionTitle>
          <div className="projects">
            {projects.map((project) => (
              <Link
                key={project.slug}
                href={'/projects/' + project.slug + '/'}
                className="project"
                aria-label={'View case study for ' + project.title}
              >
                <ProjectArt project={project} />
                <div className="projectMeta">
                  <div data-reveal data-stagger>
                    <h3 data-wave-ink>{project.title}</h3>
                    <p>{project.category}</p>
                  </div>
                  <span className="round">
                    <Arrow size={25} />
                  </span>
                </div>
              </Link>
            ))}
          </div>
        </section>
        <section id="skills" className="split">
          <Label>03 / Skills</Label>
          <div>
            <SectionTitle>Technical skills</SectionTitle>
            <div data-reveal data-stagger className="lines">
              {skills.map((item) => (
                <div key={item.title}>
                  <h3 data-wave-ink>{item.title}</h3>
                  <p>{item.tools}</p>
                </div>
              ))}
            </div>
          </div>
        </section>
        <section id="background" className="split">
          <Label>04 / Background</Label>
          <div>
            <SectionTitle>Background</SectionTitle>
            <div className="lines" data-reveal data-stagger>
              <div>
                <h3 data-wave-ink>{profile.education}</h3>
                <p>
                  {profile.program}
                  <br />
                  {profile.status}
                </p>
              </div>
              {profile.experience.map((job) => (
                <div key={job.role + job.period}>
                  <h3 data-wave-ink>{job.role}</h3>
                  <p>
                    {job.organization}
                    <br />
                    {job.period}
                  </p>
                </div>
              ))}
              <div>
                <h3 data-wave-ink>Career focus</h3>
                <p>{profile.focus}</p>
              </div>
            </div>
            <Resume />
            {process.env.NODE_ENV === 'development' && (
              <aside className="note">
                Local preview · Awaiting confirmation of degree status, employment history, and current
                contact details.{!profile.portrait && ' Portrait pending.'}
                {!profile.resume && ' Résumé pending.'}
              </aside>
            )}
          </div>
        </section>
      </div>
      <Closing />
    </>
  )
}
