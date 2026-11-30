import { Link, useParams } from 'react-router-dom'
import { api } from '../api/client.js'
import { useApi } from '../hooks/useApi.js'
import { useSeo } from '../hooks/useSeo.js'
import RichText from '../components/RichText.jsx'
import NotFound from './NotFound.jsx'

// Pages written in Admin → Content → Pages, shown at /p/<address>.
export default function ContentPage() {
  const { slug } = useParams()
  const { data: page, loading, error } = useApi(() => api.page(slug), slug)
  useSeo({ title: page?.metaTitle || page?.title || 'Page', description: page?.metaDescription || undefined })

  if (loading) return <div className="min-h-[60vh] pt-16 md:pt-24" />
  if (error?.status === 404 || !page) return <NotFound />

  return (
    <article className="pt-16 md:pt-24">
      <nav aria-label="Breadcrumb" className="container-x pb-4 pt-6 text-xs font-bold uppercase tracking-widest text-mute">
        <Link to="/" className="hover:text-bone">Home</Link>
        <span className="mx-2">/</span>
        <span className="text-bone">{page.title}</span>
      </nav>
      <header className="container-x border-b border-line pb-8">
        <h1 className="font-display text-5xl uppercase leading-[0.95] md:text-7xl">{page.title}</h1>
      </header>
      <div className="container-x max-w-3xl py-12">
        <RichText text={page.body} />
      </div>
    </article>
  )
}
