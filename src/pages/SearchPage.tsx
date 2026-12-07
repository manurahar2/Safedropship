import { useSearchParams } from 'react-router-dom'
import PremiumApp from '../premium/PremiumApp'

/**
 * Dedicated results page: `/search?q=keyword`.
 *
 * The dashboard shell is mounted on its results view with the keyword from the
 * URL, so a search is a real navigation (back works, the term can be shared) and
 * a refresh on this URL repeats the same search instead of dropping the seller on
 * the home feed.
 */
export default function SearchPage() {
  const [params] = useSearchParams()
  return <PremiumApp initialView="search" initialQuery={params.get('q') ?? ''} />
}
