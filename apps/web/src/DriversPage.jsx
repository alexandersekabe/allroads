import { getSession } from './session.js'

// Each step links somewhere useful; the link and label depend on how far along the visitor is.
const stepsFor = (session) => {
  const roles = session?.user?.roles || []
  const isDriver = roles.includes('driver')
  const isOwner = roles.includes('owner')
  return [
    { title: 'Create your account', desc: 'Register with your email and phone number, then log in.',
      href: session ? null : '#/register', cta: session ? '✓ You are signed in' : 'Create an account' },
    { title: 'Register your vehicle', desc: 'Add your taxi, bus or bakkie and licence plate, then complete the registration payment (R0.00). This is what makes you a driver or owner.',
      href: !session ? '#/register' : isDriver || isOwner ? null : '#/driver', cta: !session ? 'Start with an account' : isDriver || isOwner ? '✓ Vehicle registered' : 'Register my vehicle' },
    { title: 'Publish your trips', desc: 'Post the routes you drive, with departure time, seats or load space, and your price.',
      href: !session ? '#/login' : isDriver ? '#/driver' : isOwner ? '#/owner' : '#/driver', cta: !session ? 'Sign in' : isDriver ? 'Open driver dashboard' : isOwner ? 'Open owner dashboard' : 'Register first' },
    { title: 'Load and Ride', desc: 'Passengers and customers find your trips, book, and you get paid for every trip you complete.',
      href: '#/ride', cta: 'See how passengers book' },
  ]
}

const BENEFITS = [
  { title: 'Fill every seat and load', desc: 'Reach passengers and loads in the areas you already drive.' },
  { title: 'You set the price', desc: 'Choose your own routes, times and rates.' },
  { title: 'Know your numbers', desc: 'Track income and expenses per vehicle and see your profit for the tax year.' },
]

const FAQ = [
  { q: 'What does it cost?', a: 'Drivers pay a membership, monthly or on another interval you choose when you register your vehicle.' },
  { q: 'Which vehicles can I register?', a: 'Taxis, buses and bakkies / haulage vehicles.' },
  { q: 'Do I need the mobile app?', a: 'No. You can do everything here on the web, or use the MyRoad app on your phone with the same account.' },
]

export default function DriversPage() {
  const session = getSession()
  const roles = session?.user?.roles || []
  const isDriver = roles.includes('driver')
  const isOwner = roles.includes('owner')
  const STEPS = stepsFor(session)

  return (
    <main>
      <section className="hero">
        <div className="container">
          <p className="hero-kicker">MYROAD FOR DRIVERS</p>
          <h1>Drive with MyRoad. Load and Ride.</h1>
          <p className="lead">
            Publish your trips, find passengers and loads, and manage your fleet and earnings in one place.
          </p>
          {session && (
            <p className="drivers-hello">
              Welcome back, {session.user.full_name?.split(' ')[0]}.{' '}
              {isDriver || isOwner
                ? 'Your vehicle is registered, so your dashboard is ready.'
                : 'You are signed in as a passenger. Register a vehicle to become a driver or owner.'}
            </p>
          )}
          <div className="actions">
            {!session && (
              <>
                <a href="#/login" className="btn">Driver sign in</a>
                <a href="#/register" className="btn btn-ghost">Create an account</a>
              </>
            )}
            {session && !isDriver && !isOwner && (
              <>
                <a href="#/driver" className="btn">Register as a driver</a>
                <a href="#/owner" className="btn btn-ghost">Register as a fleet owner</a>
              </>
            )}
            {isDriver && <a href="#/driver" className="btn">Open driver dashboard</a>}
            {isOwner && <a href="#/owner" className={isDriver ? 'btn btn-ghost' : 'btn'}>Open owner dashboard</a>}
          </div>
        </div>
      </section>

      <section id="driver-steps" className="container section">
        <p className="section-kicker">HOW IT WORKS</p>
        <h2>Get on the road in four steps</h2>
        <div className="grid">
          {STEPS.map((s, i) => {
            const body = (
              <>
                <span className="num">{i + 1}</span>
                <h3>{s.title}</h3>
                <p>{s.desc}</p>
                <span className={s.href ? 'step-cta' : 'step-cta step-done'}>{s.cta}{s.href ? ' →' : ''}</span>
              </>
            )
            return s.href
              ? <a key={s.title} href={s.href} className="card step step-link">{body}</a>
              : <div key={s.title} className="card step">{body}</div>
          })}
        </div>
      </section>

      <section className="container section">
        <p className="section-kicker">WHY MYROAD</p>
        <h2>Built for drivers and owners</h2>
        <div className="grid three">
          {BENEFITS.map((b) => (
            <div key={b.title} className="card">
              <div>
                <h3>{b.title}</h3>
                <p>{b.desc}</p>
              </div>
            </div>
          ))}
        </div>
      </section>

      <section className="container section">
        <p className="section-kicker">QUESTIONS</p>
        <h2>Good to know</h2>
        <dl className="qa">
          {FAQ.map((f) => (
            <div key={f.q} className="qa-item">
              <dt><span className="qa-tag">Q</span>{f.q}</dt>
              <dd><span className="qa-tag qa-a">A</span>{f.a}</dd>
            </div>
          ))}
        </dl>
      </section>

      <section className="container section">
        <div className="cta">
          <h2>Ready to drive?</h2>
          <p>Sign in to register your vehicle and publish your first trip.</p>
          <a href={!session ? '#/login' : isOwner && !isDriver ? '#/owner' : '#/driver'} className="btn btn-light">{!session ? 'Driver sign in' : isDriver || isOwner ? 'Open my dashboard' : 'Register my vehicle'}</a>
        </div>
      </section>
    </main>
  )
}
