import { useEffect, useState } from 'react'
import AreasPage from './AreasPage.jsx'
import AuthPage from './AuthPage.jsx'
import logo from './assets/logo.png'
import DriverPage from './DriverPage.jsx'
import DriversPage from './DriversPage.jsx'
import ProfilePage from './ProfilePage.jsx'
import UserMenu from './UserMenu.jsx'
import RidePage from './RidePage.jsx'
import InboxPage from './InboxPage.jsx'
import { goTo, primaryDashboard } from './roles.js'
import OwnerPage from './OwnerPage.jsx'
import { getSession } from './session.js'
import './App.css'

const STEPS = [
  { title: 'Choose your ride', desc: 'Pick a minibus taxi, maxi taxi or bus.' },
  { title: 'Find your trip', desc: 'Enter where from and where to, add your date, and search published trips.' },
  { title: 'Book or request', desc: 'Send your booking to the driver, or make a request if no trip is listed yet. Drivers reply on WhatsApp.' },
]

const getRoute = () => {
  const h = window.location.hash
  if (h.startsWith('#/areas')) return 'areas'
  if (h.startsWith('#/ride')) return 'ride'
  if (h.startsWith('#/bakkie')) return 'bakkie'
  if (h.startsWith('#/inbox')) return 'inbox'
  if (h.startsWith('#/login')) return 'login'
  if (h.startsWith('#/register')) return 'register'
  if (h.startsWith('#/home')) return 'inbox'
  if (h.startsWith('#/profile')) return 'profile'
  if (h.startsWith('#/drivers')) return 'drivers'
  if (h.startsWith('#/driver')) return 'driver'
  if (h.startsWith('#/owner')) return 'owner'
  return 'home'
}

export default function App() {
  const [route, setRoute] = useState(getRoute)
  const [session, setSession] = useState(getSession)

  useEffect(() => {
    const onSession = () => setSession(getSession())
    window.addEventListener('session', onSession)
    return () => window.removeEventListener('session', onSession)
  }, [])

  // Logged-in users skip the login/register pages and land on their own dashboard; account pages need a session.
  const authPage = route === 'login' || route === 'register'
  const page = session && authPage ? 'redirect'
    : !session && ['driver', 'owner', 'profile', 'inbox'].includes(route) ? 'login'
    : route

  useEffect(() => {
    if (page === 'redirect') goTo(primaryDashboard(session.user.roles))
  }, [page, session])

  useEffect(() => {
    const onHash = () => {
      setRoute(getRoute())
      const id = window.location.hash.slice(1)
      if (id && !id.startsWith('/')) setTimeout(() => document.getElementById(id)?.scrollIntoView(), 0)
      else window.scrollTo(0, 0)
    }
    window.addEventListener('hashchange', onHash)
    return () => window.removeEventListener('hashchange', onHash)
  }, [])

  return (
    <>
      <header className="nav">
        <div className="container nav-inner">
          <a href="#/" className="logo"><img src={logo} alt="MyRoad - Load and Ride" /></a>
          <nav>
            <a href="#/" className={route === 'home' ? 'active' : ''}>Home</a>
            <a href="#/ride" className={route === 'ride' ? 'active' : ''}>Choose a ride</a>
            <a href="#/bakkie" className={route === 'bakkie' ? 'active' : ''}>Bakkie</a>
            <a href="#/drivers" className={route === 'drivers' ? 'active' : ''}>Drivers</a>
            <a href="#/areas" className={route === 'areas' ? 'active' : ''}>Areas</a>
            {session ? (
              <UserMenu user={session.user} />
            ) : (
              <>
                <a href="#/login" className={route === 'login' ? 'active' : ''}>Log in</a>
                <a href="#/register" className="btn btn-sm">Register</a>
              </>
            )}
          </nav>
        </div>
      </header>

      {page === 'areas' ? <AreasPage />
        : page === 'login' ? <AuthPage mode="login" />
        : page === 'register' ? <AuthPage mode="register" />
        : page === 'redirect' ? null
        : page === 'ride' ? <RidePage key="ride" />
        : page === 'bakkie' ? <RidePage key="bakkie" fixedType="bakkie" />
        : page === 'inbox' ? <InboxPage session={session} />
        : page === 'profile' ? <ProfilePage session={session} />
        : page === 'drivers' ? <DriversPage />
        : page === 'driver' ? <DriverPage />
        : page === 'owner' ? <OwnerPage />
        : <main>
        <section className="hero">
          <div className="container">
            <p className="hero-kicker">YOUR JOURNEY STARTS HERE</p>
            <h1>Where are we moving today?</h1>
            <p className="lead">
              Minibus taxis, maxi taxis and buses. Find a trip, book your seat and get
              confirmed by the driver on WhatsApp.
            </p>
            <div className="actions">
              <a href="#/ride" className="btn">Choose a ride</a>
              <a href="#how" className="btn btn-ghost">How it works</a>
            </div>
          </div>
        </section>

      </main>}

      <footer id="how" className="footer">
        <div className="container">
          <div className="footer-how">
            <p className="section-kicker">SIMPLE FROM THE START</p>
            <h2>How it works</h2>
            <div className="grid three">
              {STEPS.map((s, i) => (
                <div key={s.title} className="step">
                  <span className="num">{i + 1}</span>
                  <h3>{s.title}</h3>
                  <p>{s.desc}</p>
                </div>
              ))}
            </div>
          </div>
          <p className="footer-copy">© {new Date().getFullYear()} MyRoad. Load and Ride.</p>
        </div>
      </footer>
    </>
  )
}
