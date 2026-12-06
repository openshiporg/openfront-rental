import Image, { type ImageProps } from 'next/image';

/** Bundled stay photos go through the image optimizer, so a card or thumbnail downloads a
 * photo sized for its slot instead of the full original. Photos a host adds by URL can live
 * on any host, which the optimizer's allow-list would refuse, so absolute URLs are served
 * directly. Keep all caller layout/loading/accessibility props unchanged.
 */
export function StayImage(props: ImageProps) {
  const remotePhoto = typeof props.src === 'string' && /^https?:\/\//i.test(props.src);
  return <Image {...props} alt={props.alt} unoptimized={remotePhoto || props.unoptimized} />;
}
