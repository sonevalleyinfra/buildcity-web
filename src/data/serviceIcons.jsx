// Real studio-style images for the 8 construction services

const SERVICE_IMAGES = {
  construction: "/services/construction.webp",
  architect: "/services/architect.webp",
  painting: "/services/painting.webp",
  electrical: "/services/electrical.webp",
  plumbing: "/services/plumbing.webp",
  concrete: "/services/concrete.webp",
  flooring: "/services/flooring.webp",
  waterproofing: "/services/waterproofing.webp",
};

export function renderServiceLogo(serviceId, className = "w-11 h-11") {
  const src = SERVICE_IMAGES[serviceId] || SERVICE_IMAGES.construction;
  return (
    <img
      src={src}
      alt=""
      loading="lazy"
      decoding="async"
      className={`object-contain select-none ${className}`}
    />
  );
}
