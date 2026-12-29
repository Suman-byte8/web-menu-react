import { HOTEL } from '../../data/site.js'

const LINK = 'inline-block py-1.5 transition-colors hover:text-ember'

/** Hotel address, phone, email and links to the hotel's own site. */
function ContactFooter() {
  return (
    <footer className="reveal flex flex-col items-center gap-2 text-center font-body text-body-sm text-mist">
      <p className="font-headline text-title-md text-ink">{HOTEL.name}</p>
      <address className="not-italic">
        {HOTEL.street}, {HOTEL.city}, {HOTEL.region} {HOTEL.postalCode}
        <span className="mt-1 flex flex-wrap justify-center gap-x-5 font-semibold text-honey">
          <a href={`tel:${HOTEL.phone}`} className={LINK}>
            {HOTEL.phoneText}
          </a>
          <a href={`mailto:${HOTEL.email}`} className={LINK}>
            {HOTEL.email}
          </a>
        </span>
      </address>
      <ul className="flex flex-wrap justify-center gap-x-5">
        {[...HOTEL.pages, ...HOTEL.social].map(({ label, href }) => (
          <li key={href}>
            <a href={href} className={LINK}>
              {label}
            </a>
          </li>
        ))}
      </ul>
    </footer>
  )
}

export default ContactFooter
