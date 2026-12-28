export function Avatar({ name, image, large = false }: { name?: string; image?: string | null; large?: boolean }) {
  return <span className={`avatar ${large ? 'avatar-large' : ''}`} aria-hidden="true">{image ? <img src={image} alt="" /> : name?.trim()[0]?.toUpperCase() || 'G'}</span>;
}
