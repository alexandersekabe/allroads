import { useState } from 'react'

const STATS = [
  { n: '3', l: 'launch towns' },
  { n: '3', l: 'delivery speeds' },
  { n: '1', l: 'driver network' },
  { n: '24h', l: 'tracking updates' },
]

const SERVICES = [
  { icon: '⚡', name: 'Same Day', desc: 'Handed in the morning, delivered by evening between our launch towns.' },
  { icon: '📦', name: 'Next Day', desc: 'Collected today, delivered the next working day on local routes.' },
  { icon: '🚚', name: 'Economy Road', desc: 'The budget option for parcels that are not in a hurry.' },
]

const SOLUTIONS = [
  { icon: '🛍️', name: 'Shops & retail', desc: 'Keep stock moving between your storeroom, your stall and your customers.' },
  { icon: '🌾', name: 'Farms & agriculture', desc: 'Get produce, feed and spares to and from the farm without a long trip to town.' },
  { icon: '📄', name: 'Documents & small parcels', desc: 'Contracts, forms and small packages delivered and signed for.' },
  { icon: '🔧', name: 'Spares & hardware', desc: 'Urgent parts for workshops and builders, delivered where the job is.' },
]

export default function Home({ session, openAuth }) {
  const [waybill, setWaybill] = useState('')
  
  const track = (e) => {
    e.preventDefault()
    if (waybill.trim()) window.location.hash = `#/track/${waybill.trim().toUpperCase()}`
  }

  return (
    <>
      <section className="quick-bar" aria-label="Quick actions">
        <div className="shell quick-inner">
          {session
            ? <a className="button outline-light" href="#/parcels">My parcels</a>
            : <button type="button" className="button outline-light" onClick={openAuth}>Open an account</button>}
          <a className="button outline-light" href="#/send">Get a quote</a>
          <a className="button cream" href="#/send">Send a parcel</a>
        </div>
      </section>

      <section className="hero"><div className="shell hero-grid">
        <div>
          <p className="eyebrow light">LOCAL CONNECTIONS. RELIABLE DELIVERY.</p>
          <h1>Moving your parcels, <em>together.</em></h1>
          <p className="hero-copy">A new courier service connecting communities across the North West.</p>
          {session && <p className="welcome">Welcome, {session.user?.full_name || 'back'}.</p>}
          <div className="hero-actions"><a className="button cream" href="#/send">Send a parcel <span aria-hidden="true">→</span></a></div>
        </div>
        <form className="track-card" onSubmit={track}>
          <p className="eyebrow">TRACK A PARCEL</p>
          <h2>Want to track your parcel?</h2>
          <label>Waybill number
            <input value={waybill} onChange={(e) => setWaybill(e.target.value)} placeholder="e.g. BK123456" />
          </label>
          <button className="button primary full">Go</button>
        </form>
      </div></section>

      <section className="stats-band" aria-label="At a glance"><div className="shell">
        <h2>How we get your package from A to B, seamlessly</h2>
        <div className="stats">
          {STATS.map((s) => <div key={s.l}><strong>{s.n}</strong><span>{s.l}</span></div>)}
        </div>
      </div></section>

      <section id="services" className="section shell">
        <div className="section-heading"><div>
          <p className="eyebrow">OUR SERVICES</p>
          <h2>From a single parcel to a full delivery route</h2>
        </div><p>Hand it to us and we will deliver.</p></div>
        <div className="cards three">
          {SERVICES.map((s) => (
            <article key={s.name} className="tile"><span className="tile-icon" aria-hidden="true">{s.icon}</span><h3>{s.name}</h3><p>{s.desc}</p></article>
          ))}
        </div>
        <p className="section-note">Prices are estimates based on towns, weight and speed. <a href="#/send"><strong>Get a quote</strong></a>.</p>
      </section>

      <section id="solutions" className="solutions"><div className="shell">
        <p className="eyebrow">SOLUTIONS</p>
        <h2>Looking for a solution for your industry?</h2>
        <p className="solutions-lead">Every sector has different stakes. We can handle it.</p>
        <div className="cards four">
          {SOLUTIONS.map((s) => (
            <article key={s.name} className="tile light"><span className="tile-icon" aria-hidden="true">{s.icon}</span><h3>{s.name}</h3><p>{s.desc}</p></article>
          ))}
        </div>
      </div></section>

      <section id="how" className="section shell"><div className="section-heading"><div><p className="eyebrow">THE BAKIE WAY</p><h2>Delivery, made personal.</h2></div><p>Built around local routes and people who know them.</p></div>
        <div className="steps"><article><span>01</span><h3>Tell us what you’re sending</h3><p>Choose the delivery option that works for you.</p></article><article><span>02</span><h3>We find the right driver</h3><p>Bakie staff select a driver for your delivery.</p></article><article><span>03</span><h3>Follow the journey</h3><p>Keep up with delivery status as your parcel moves.</p></article></div>
      </section>

      <section id="coverage" className="coverage"><div className="shell coverage-inner"><div><p className="eyebrow light">STARTING CLOSE TO HOME</p><h2>Rooted in the North West.</h2><p>Our initial service area is planned around these communities.</p></div><div className="towns"><span>Mahikeng</span><span>Zeerust</span><span>Lichtenburg</span></div></div></section>
    </>
  )
}
