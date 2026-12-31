import Link from 'next/link'

export default function Missing() {
  return (
    <div className="wrap study">
      <h1>
        Page not found<span>.</span>
      </h1>
      <Link className="pill" href="/">
        Back home
      </Link>
    </div>
  )
}
