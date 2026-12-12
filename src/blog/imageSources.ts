export function imageSources(src: string, sizes: string) {
  const srcSet = import.meta.env.BLOG_IMAGE_SETS?.[src];
  return srcSet ? { srcSet, sizes, src } : { src };
}
