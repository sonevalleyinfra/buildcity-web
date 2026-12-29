/** The colour a paint is mixed in, on the corner of its picture. The picture's frame has to be "relative". small: for a picture of 56 px. */
export default function ColourDot({ hex, small = false }) {
  return hex ? <span aria-hidden="true" style={{ backgroundColor: hex }} className={`absolute bottom-1 right-1 rounded-full shadow-[0_1px_3px_rgba(15,23,42,0.35)] ring-2 ring-white ${small ? "h-4 w-4" : "h-6 w-6"}`} /> : null;
}
