import { useRegion } from "../context/RegionContext";

export default function RegionPicker({ trigger, className = "inline-flex cursor-pointer" }) {
  const { region, canChooseRegion, setIsLocationModalOpen } = useRegion();

  const handleOpen = (e) => {
    if (e) {
      e.preventDefault();
      e.stopPropagation();
    }
    if (setIsLocationModalOpen) {
      setIsLocationModalOpen(true);
    }
  };

  // One served district: show where we deliver, with nothing to press.
  if (!canChooseRegion) {
    return (
      <div aria-label={`Delivery location: ${region?.name || "Varanasi"}`} className={className.replace("cursor-pointer", "")}>
        {trigger ? trigger(region || { name: "Varanasi" }, false) : <span>{region?.name || "Varanasi"}</span>}
      </div>
    );
  }

  return (
    <div
      role="button"
      tabIndex={0}
      onClick={handleOpen}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          handleOpen(e);
        }
      }}
      aria-haspopup="dialog"
      aria-label={`Delivery location: ${region?.name || "Varanasi"}. Change`}
      className={className}
    >
      {trigger ? trigger(region || { name: "Varanasi" }, true) : <span>{region?.name || "Varanasi"}</span>}
    </div>
  );
}