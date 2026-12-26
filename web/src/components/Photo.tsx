const files = import.meta.glob<string>('../assets/photos/*.{webp,avif}', { eager: true, query: '?url', import: 'default' })
const url = (name: string, size: string, type: string) => files[`../assets/photos/${name}-${size}.${type}`]

/** Decorative hero photo. The text beside it carries the meaning, so the alt text stays empty. */
export function Photo({ name, className }: { name: string; className?: string }) {
  return (
    <picture>
      <source media="(max-width: 767px)" type="image/avif" srcSet={url(name, 'small', 'avif')} />
      <source media="(max-width: 767px)" type="image/webp" srcSet={url(name, 'small', 'webp')} />
      <source type="image/avif" srcSet={url(name, 'large', 'avif')} />
      <img src={url(name, 'large', 'webp')} alt="" width={1600} height={900} fetchPriority="high" className={className} />
    </picture>
  )
}
