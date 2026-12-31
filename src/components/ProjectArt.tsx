import Image from 'next/image'
import { asset, type Project } from '@/content'
import styles from './ProjectArt.module.css'

function Reading() {
  return (
    <div className={styles.reader}>
      <div>
        <strong>Particles</strong>
        <span>Sample shelf</span>
      </div>
      <div className={styles.book}>
        <i />
        <b>
          Chapter 06
          <br />
          <small>Reading progress</small>
        </b>
        <em>62%</em>
      </div>
      <div className={styles.track} />
      <div className={styles.journals}>
        <span>Private journal</span>
        <span>Shared journal</span>
      </div>
    </div>
  )
}

function Network() {
  return (
    <svg viewBox="0 0 640 400" className={styles.network}>
      <defs>
        <radialGradient id="node" cx=".32" cy=".22" r=".8">
          <stop stopColor="white" />
          <stop offset=".68" stopColor="#bcc2cf" />
          <stop offset="1" stopColor="#515460" />
        </radialGradient>
      </defs>
      {[0, 1].map((i) => (
        <g key={i} transform={'translate(' + (174 + i * 292) + ' 178)'}>
          {[94, 116, 136].map((r, k) => (
            <circle
              key={r}
              r={r}
              stroke="#abb4d6"
              strokeOpacity={k === 0 ? 0.6 : 0.18}
              fill="none"
              strokeDasharray={k === 1 ? '1 5' : ''}
            />
          ))}
          {Array.from({ length: 8 }, (_, j) => (
            <g key={j} transform={'rotate(' + j * 45 + ')'}>
              <path
                d="M0 -94L66 -66 94 0"
                fill="none"
                stroke="#517cff"
                strokeWidth="2.5"
                strokeDasharray={i ? '4 6' : ''}
              />
              <circle cy="-94" r="12" fill={j === 0 || (!i && j % 2) ? '#3863ff' : 'url(#node)'} />
            </g>
          ))}
          <text textAnchor="middle" y="7" fill="white" fontSize="22">
            {i ? 'Pull' : 'Push'}
          </text>
        </g>
      ))}
      <text x="320" y="362" textAnchor="middle" fill="#b4b9cc" fontSize="14" letterSpacing="2">
        8 PEERS / TCP RING
      </text>
    </svg>
  )
}

export function ProjectArt({ project, detail = false }: { project: Project; detail?: boolean }) {
  return (
    <figure className={[styles.art, styles[project.slug], detail ? styles.detail : ''].join(' ')}>
      {project.image ? (
        <Image
          src={asset(project.image)}
          alt={project.alt}
          width={project.slug === 'matchline' ? 1440 : 1360}
          height={project.slug === 'matchline' ? 1170 : 790}
          priority={detail}
        />
      ) : (
        <div role="img" aria-label={project.alt}>
          {project.slug === 'particles' ? <Reading /> : <Network />}
        </div>
      )}
      {project.slug === 'particles' && <figcaption>Illustration · sample data</figcaption>}
    </figure>
  )
}
