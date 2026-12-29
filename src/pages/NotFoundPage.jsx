import { Link } from 'react-router'
import { ROUTES } from '../data/site.js'
import { useDocumentTitle } from '../hooks/useDocumentTitle.js'
import BackButton from '../shared/BackButton.jsx'
import Header from '../shared/Header.jsx'
import PageLayout from '../shared/PageLayout.jsx'
import { EmptyState } from '../UI/index.js'

/** Unknown address. The server sends this with a real 404 status (404.html). */
function NotFoundPage() {
  useDocumentTitle('Page not found — SILK INN Malda')

  return (
    <PageLayout withDock={false} header={<Header leading={<BackButton />} />}>
      <EmptyState icon="search_off" title="Page not found">
        This page may have moved.{' '}
        <Link to={ROUTES.home} className="font-semibold text-honey underline underline-offset-2">
          See all menus
        </Link>
      </EmptyState>
    </PageLayout>
  )
}

export default NotFoundPage
