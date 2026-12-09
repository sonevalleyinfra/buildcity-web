import { useState, useMemo, useEffect } from "react";
import { useSearchParams, useParams, useNavigate, Link } from "react-router-dom";
import { useAuth } from "../../context/AuthContext";
import { useAdmin } from "../../context/AdminContext";
import Navbar from "../../components/Navbar";
import MobileHeader from "../../components/ui/MobileHeader";
import { useAlert } from "../../context/AlertContext";
import {
  CheckIcon,
  FileTextIcon,
  HardHatIcon,
  PackageIcon,
  PinIcon,
  PlusIcon,
  ShieldCheckIcon,
  StoreIcon,
  HomeIcon,
  MapIcon,
} from "../../components/ui/Icons";
import Footer from "../../components/Footer";
import {
  constructionServices,
  getServiceById,
  varanasiServiceAreas,
  varanasiRoadAccessOptions,
  varanasiPlotStatusOptions,
  varanasiAuthorityOptions,
  serviceMaterialSpecs,
} from "../../data/servicesData";
import { renderServiceLogo } from "../../data/serviceIcons";
import { cleanProductImage } from "../../utils/productImage";

const FLOOR_OPTIONS = ["Ground (G)", "G + 1", "G + 2", "G + 3"];
const WHATSAPP_NUMBER = "919956886527";

export default function ServiceBooking() {
  const { serviceId: routeServiceId } = useParams();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const { products = [] } = useAdmin();
  const { showAlert } = useAlert();

  const initialServiceId = routeServiceId || searchParams.get("service") || "construction";
  const subParam = searchParams.get("sub") || "";
  const initialModeParam =
    searchParams.get("mode") === "without_material" ? "without_material" : "with_material";

  const [selectedServiceId, setSelectedServiceId] = useState(initialServiceId);
  const [packageMode, setPackageMode] = useState(initialModeParam);

  useEffect(() => {
    const nextId = routeServiceId || searchParams.get("service");
    if (nextId && nextId !== selectedServiceId) {
      setSelectedServiceId(nextId);
    }
  }, [routeServiceId, searchParams, selectedServiceId]);

  const service = useMemo(() => getServiceById(selectedServiceId), [selectedServiceId]);
  const showVdaField = service.id === "construction" || service.id === "architect";

  // Scope & estimator states
  const [propertyType, setPropertyType] = useState("house");
  const [floors, setFloors] = useState("G + 1");
  const [areaSqFt, setAreaSqFt] = useState(service.defaultArea || 1000);
  const [selectedSubServices, setSelectedSubServices] = useState(() => {
    if (subParam && service.subServices?.includes(subParam)) {
      return [subParam];
    }
    return service.subServices || [];
  });

  // Varanasi site & contact states
  const [varanasiAreaId, setVaranasiAreaId] = useState(varanasiServiceAreas[0].id);
  const [sitePincode, setSitePincode] = useState(varanasiServiceAreas[0].pincode);
  const [roadAccess, setRoadAccess] = useState("colony_road");
  const [plotStatus, setPlotStatus] = useState("empty_plot");
  const [vdaStatus, setVdaStatus] = useState("vda_approved");

  const [customerName, setCustomerName] = useState(user?.name || "");
  const [customerPhone, setCustomerPhone] = useState(user?.phone || "");
  const [siteAddress, setSiteAddress] = useState(user?.address || "");
  const [preferredDate, setPreferredDate] = useState(() => {
    const tomorrow = new Date();
    tomorrow.setDate(tomorrow.getDate() + 1);
    return tomorrow.toISOString().split("T")[0];
  });
  const [preferredTime, setPreferredTime] = useState("10:00 AM - 01:00 PM");
  const [specialNotes, setSpecialNotes] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [bookingSuccess, setBookingSuccess] = useState(null);
  const [selectedMaterials, setSelectedMaterials] = useState({});

  const selectedAreaObj = useMemo(
    () => varanasiServiceAreas.find((a) => a.id === varanasiAreaId) || varanasiServiceAreas[0],
    [varanasiAreaId]
  );

  const varanasiLiveProducts = useMemo(() => {
    return (products || []).filter((p) => {
      if (!p) return false;
      if (p.approvalStatus !== "APPROVED" && p.approvalStatus !== undefined) return false;
      if (
        p.isVendorSuspended === true ||
        p.vendor?.status === "SUSPENDED" ||
        p.vendorStatus === "SUSPENDED" ||
        p.isActive === false
      ) {
        return false;
      }
      const pReg = (p.regionName || p.districtName || p.vendor?.region?.name || "varanasi")
        .toLowerCase()
        .trim();
      return pReg.includes("varanasi") || pReg === "";
    });
  }, [products]);

  const materialGroups = useMemo(() => {
    const specs = serviceMaterialSpecs[service.id] || [];
    return specs.map((spec) => {
      const curated = (spec.bestProducts || []).map((bp) => ({
        key: `brand-${bp.name}`,
        choiceLabel: bp.name,
        spec: bp.spec,
      }));

      const seenNames = new Set(curated.map((c) => c.choiceLabel.toLowerCase()));
      const extraStoreOptions = varanasiLiveProducts
        .filter((p) => {
          const hay = [p.name, p.brand, p.categoryName, p.category?.name]
            .filter(Boolean)
            .join(" ")
            .toLowerCase();
          const hasInclude = spec.keywords.some((kw) => hay.includes(kw.toLowerCase()));
          const hasExclude = (spec.excludeKeywords || []).some((ex) =>
            hay.includes(ex.toLowerCase())
          );
          return hasInclude && !hasExclude;
        })
        .filter((p) => p.name && !seenNames.has(p.name.toLowerCase()))
        .slice(0, 4)
        .map((p) => ({
          key: `store-${p.id}`,
          choiceLabel: p.name,
          spec: p.brand || "BuildCity Catalog",
          image: cleanProductImage(p.images?.[0] || p.image || ""),
        }));

      return {
        ...spec,
        options: [...curated, ...extraStoreOptions],
      };
    });
  }, [service.id, varanasiLiveProducts]);

  // Sync default area, sub-services & default material choices when service changes
  useEffect(() => {
    if (service?.defaultArea) {
      setAreaSqFt(service.defaultArea);
    }
    if (service?.subServices?.length > 0) {
      if (subParam && service.subServices.includes(subParam)) {
        setSelectedSubServices([subParam]);
      } else {
        setSelectedSubServices(service.subServices);
      }
    }
  }, [selectedServiceId, service, subParam]);

  useEffect(() => {
    const defaults = {};
    materialGroups.forEach((group) => {
      if (group.options.length > 0) {
        const first = group.options[0];
        defaults[group.id] = {
          groupLabel: group.label,
          choiceLabel: first.choiceLabel,
          spec: first.spec,
        };
      }
    });
    setSelectedMaterials(defaults);
  }, [selectedServiceId, materialGroups]);

  const handleSelectMaterial = (group, choice) => {
    setSelectedMaterials((prev) => ({
      ...prev,
      [group.id]: {
        groupLabel: group.label,
        ...choice,
      },
    }));
  };

  const selectedMaterialsList = useMemo(
    () => Object.values(selectedMaterials).filter((m) => m?.choiceLabel),
    [selectedMaterials]
  );

  const handleServiceSwitch = (nextId) => {
    setSelectedServiceId(nextId);
    setBookingSuccess(null);
    navigate(`/services/${nextId}`);
  };

  const handleVaranasiAreaChange = (areaId) => {
    setVaranasiAreaId(areaId);
    const matched = varanasiServiceAreas.find((a) => a.id === areaId);
    if (matched) {
      setSitePincode(matched.pincode);
    }
  };

  const toggleSubService = (sub) => {
    setSelectedSubServices((prev) =>
      prev.includes(sub)
        ? prev.length > 1
          ? prev.filter((s) => s !== sub)
          : prev
        : [...prev, sub]
    );
  };

  // Pricing calculations
  const ratePerSqFt =
    packageMode === "with_material" ? service.withMaterialRate : service.withoutMaterialRate;
  const estimatedCost = useMemo(() => {
    const area = Number(areaSqFt) || 0;
    return Math.round(area * ratePerSqFt);
  }, [areaSqFt, ratePerSqFt]);

  const presetAreas = [500, 1000, 1500, 2000, 3000];

  const handleBookNow = (e) => {
    e.preventDefault();
    if (!customerName.trim()) {
      showAlert({ title: "Name required", message: "Please enter your full name.", type: "warning" });
      return;
    }
    if (!customerPhone.trim() || customerPhone.replace(/\D/g, "").length !== 10) {
      showAlert({
        title: "Check mobile number",
        message: "Please enter a valid 10-digit mobile number.",
        type: "warning",
      });
      return;
    }
    if (!siteAddress.trim()) {
      showAlert({
        title: "Site address required",
        message: "Please enter your plot address or nearby landmark in Varanasi.",
        type: "warning",
      });
      return;
    }
    if (sitePincode.replace(/\D/g, "").length !== 6) {
      showAlert({
        title: "Check Varanasi pincode",
        message: "Please enter a valid 6-digit Varanasi pincode (e.g. 221005).",
        type: "warning",
      });
      return;
    }

    setIsSubmitting(true);

    const roadLabel =
      varanasiRoadAccessOptions.find((r) => r.id === roadAccess)?.label || roadAccess;
    const plotLabel =
      varanasiPlotStatusOptions.find((p) => p.id === plotStatus)?.label || plotStatus;
    const vdaLabel =
      varanasiAuthorityOptions.find((v) => v.id === vdaStatus)?.label || vdaStatus;

    const bookingId = "BC-VNS-" + Math.floor(100000 + Math.random() * 900000);
    const bookingRecord = {
      id: bookingId,
      serviceId: service.id,
      serviceName: service.name,
      packageMode,
      packageTitle:
        packageMode === "with_material" ? service.withMaterialTitle : service.withoutMaterialTitle,
      areaSqFt: Number(areaSqFt),
      ratePerSqFt,
      estimatedCost,
      propertyType,
      floors,
      subServicesSelected: selectedSubServices,
      selectedMaterials: packageMode === "with_material" ? selectedMaterialsList : [],
      customerName: customerName.trim(),
      customerPhone: customerPhone.trim(),
      siteAddress: siteAddress.trim(),
      city: "Varanasi",
      varanasiArea: selectedAreaObj.name,
      varanasiZone: selectedAreaObj.zone,
      sitePincode: sitePincode.trim(),
      roadAccess: roadLabel,
      plotStatus: plotLabel,
      vdaStatus: showVdaField ? vdaLabel : null,
      preferredDate,
      preferredTime,
      specialNotes: specialNotes.trim(),
      status: "CONFIRMED",
      paymentAmountDueNow: 0,
      createdAt: new Date().toISOString(),
    };

    try {
      const existing = JSON.parse(localStorage.getItem("buildcity_service_bookings") || "[]");
      existing.unshift(bookingRecord);
      localStorage.setItem("buildcity_service_bookings", JSON.stringify(existing));
    } catch {
      // safe fallback
    }

    setTimeout(() => {
      setIsSubmitting(false);
      setBookingSuccess(bookingRecord);
      window.scrollTo({ top: 0, behavior: "smooth" });
    }, 450);
  };

  const whatsappUrl = useMemo(() => {
    if (!bookingSuccess) return "";
    const materialsText =
      bookingSuccess.selectedMaterials?.length > 0
        ? bookingSuccess.selectedMaterials
            .map((m) => `${m.groupLabel}: ${m.choiceLabel}${m.source === "store" ? " (In Store)" : ""}`)
            .join("; ")
        : null;
    const lines = [
      `*BuildCity Varanasi Service Booking (${bookingSuccess.id})*`,
      `Service: ${bookingSuccess.serviceName}`,
      `Package: ${bookingSuccess.packageMode === "with_material" ? "With Material" : "Labour Only"} (₹${bookingSuccess.ratePerSqFt}/${service.unit})`,
      `Scope: ${bookingSuccess.subServicesSelected.join(", ")}`,
      materialsText ? `Materials: ${materialsText}` : null,
      `Property: ${bookingSuccess.propertyType.toUpperCase()} | ${bookingSuccess.floors} | ${bookingSuccess.areaSqFt} sq.ft`,
      `Est. Budget: ₹${bookingSuccess.estimatedCost.toLocaleString("en-IN")}`,
      `City: Varanasi - ${bookingSuccess.varanasiArea} (${bookingSuccess.sitePincode})`,
      `Address: ${bookingSuccess.siteAddress}`,
      `Road Access: ${bookingSuccess.roadAccess} | Site: ${bookingSuccess.plotStatus}`,
      bookingSuccess.vdaStatus ? `VDA Status: ${bookingSuccess.vdaStatus}` : null,
      `Visit Slot: ${bookingSuccess.preferredDate} (${bookingSuccess.preferredTime})`,
      `Contact: ${bookingSuccess.customerName} (+91 ${bookingSuccess.customerPhone})`,
      bookingSuccess.specialNotes ? `Notes: ${bookingSuccess.specialNotes}` : null,
    ].filter(Boolean);
    return `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(lines.join("\n"))}`;
  }, [bookingSuccess, service.unit]);

  return (
    <div
      data-storefront
      className="min-h-screen bg-slate-50 flex flex-col selection:bg-brand-500 selection:text-white"
    >
      <div className="hidden lg:block">
        <Navbar />
      </div>
      <MobileHeader title={service.name} subtitle="Varanasi · Free site visit" />

      <main className="bc-fade-in flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-4 sm:py-8 pb-24 lg:pb-12 space-y-5">
        {/* Breadcrumb */}
        <nav
          aria-label="Breadcrumb"
          className="hidden lg:flex items-center justify-between text-sm text-slate-500"
        >
          <div className="flex items-center gap-1.5">
            <Link to="/" className="hover:text-navy-950 transition-colors">
              Home
            </Link>
            <span className="text-slate-300">/</span>
            <Link to="/services" className="hover:text-navy-950 transition-colors">
              Varanasi Services
            </Link>
            <span className="text-slate-300">/</span>
            <span className="text-navy-950 font-medium">{service.name}</span>
          </div>
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-orange-50 text-brand-700 text-xs font-semibold">
            <PinIcon className="h-3.5 w-3.5" />
            Currently serving Varanasi
          </span>
        </nav>

        {/* Horizontal Quick Service Switcher */}
        {!bookingSuccess && (
          <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
            {constructionServices.map((item) => {
              const active = item.id === service.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleServiceSwitch(item.id)}
                  className={`px-3.5 py-2 rounded-xl text-xs font-semibold whitespace-nowrap transition-all flex items-center gap-2 cursor-pointer shrink-0 ${
                    active
                      ? "bg-navy-950 text-white shadow-xs"
                      : "bg-white text-slate-700 ring-1 ring-slate-200/80 hover:bg-slate-100"
                  }`}
                >
                  <span>{item.shortName || item.name}</span>
                </button>
              );
            })}
          </div>
        )}

        {bookingSuccess ? (
          /* Confirmation Success Screen */
          <div className="bc-pop-in max-w-2xl mx-auto bg-white rounded-3xl p-6 sm:p-10 ring-1 ring-slate-200/80 text-center space-y-6">
            <div className="w-16 h-16 bg-emerald-50 rounded-full flex items-center justify-center mx-auto">
              <span className="flex h-11 w-11 items-center justify-center rounded-full bg-emerald-600 text-white">
                <CheckIcon className="h-6 w-6" strokeWidth={2.6} />
              </span>
            </div>

            <div>
              <span className="inline-block px-3 py-1 rounded-full bg-emerald-50 text-emerald-700 text-xs font-semibold mb-2">
                Varanasi Site Visit Confirmed
              </span>
              <h1 className="text-xl sm:text-2xl font-bold text-navy-950 tracking-tight">
                Your free site inspection is scheduled
              </h1>
              <p className="text-sm text-slate-500 mt-1 max-w-md mx-auto">
                Our Varanasi site engineer will visit your plot for physical measurement and a detailed written BOQ.
              </p>
            </div>

            <div className="bg-slate-50 rounded-2xl p-4 sm:p-6 text-left border border-slate-200/80 space-y-3 text-xs sm:text-sm">
              <div className="flex justify-between items-center pb-3 border-b border-slate-200">
                <span className="font-semibold text-slate-500">Booking Reference</span>
                <span className="font-mono font-bold text-navy-950 text-sm sm:text-base">
                  {bookingSuccess.id}
                </span>
              </div>
              <div className="flex justify-between items-center">
                <span className="text-slate-500 font-medium">Service</span>
                <span className="font-semibold text-navy-950">{bookingSuccess.serviceName}</span>
              </div>
              <div className="flex justify-between items-center">
                <span className="text-slate-500 font-medium">Execution Package</span>
                <span className="font-semibold text-brand-600">
                  {bookingSuccess.packageMode === "with_material"
                    ? "With material (turnkey)"
                    : "Labour only"}
                </span>
              </div>
              {bookingSuccess.subServicesSelected?.length > 0 && (
                <div className="flex justify-between items-start gap-2">
                  <span className="text-slate-500 font-medium shrink-0">Scope of Work</span>
                  <div className="flex flex-wrap gap-1 justify-end max-w-xs">
                    {bookingSuccess.subServicesSelected.map((s, idx) => (
                      <span
                        key={idx}
                        className="bg-slate-200/80 text-navy-950 font-semibold text-[11px] px-2 py-0.5 rounded-md"
                      >
                        {s}
                      </span>
                    ))}
                  </div>
                </div>
              )}
              {bookingSuccess.selectedMaterials?.length > 0 && (
                <div className="flex justify-between items-start gap-2">
                  <span className="text-slate-500 font-medium shrink-0">Chosen Materials</span>
                  <div className="flex flex-col gap-1 items-end text-right max-w-xs">
                    {bookingSuccess.selectedMaterials.map((m, idx) => (
                      <span
                        key={idx}
                        className="bg-orange-50 text-navy-950 border border-orange-200/70 font-medium text-[11px] px-2 py-0.5 rounded-md"
                      >
                        <strong className="font-semibold">{m.groupLabel}:</strong> {m.choiceLabel}
                      </span>
                    ))}
                  </div>
                </div>
              )}
              <div className="flex justify-between items-center">
                <span className="text-slate-500 font-medium">Property &amp; Area</span>
                <span className="font-bold text-navy-950">
                  {bookingSuccess.floors} · {bookingSuccess.areaSqFt.toLocaleString("en-IN")} sq.ft
                </span>
              </div>
              <div className="flex justify-between items-center">
                <span className="text-slate-500 font-medium">Estimated Budget</span>
                <span className="font-bold text-navy-950 text-base">
                  ₹{bookingSuccess.estimatedCost.toLocaleString("en-IN")}
                </span>
              </div>
              <div className="flex justify-between items-center">
                <span className="text-slate-500 font-medium">Visit Date &amp; Slot</span>
                <span className="font-semibold text-navy-950">
                  {bookingSuccess.preferredDate} ({bookingSuccess.preferredTime})
                </span>
              </div>
              <div className="flex justify-between items-start pt-2 border-t border-slate-200 gap-3">
                <span className="text-slate-500 font-medium shrink-0">Varanasi Site</span>
                <span className="font-semibold text-navy-950 text-right max-w-xs">
                  {bookingSuccess.siteAddress}, {bookingSuccess.varanasiArea}, Varanasi -{" "}
                  {bookingSuccess.sitePincode}
                </span>
              </div>
              <div className="flex justify-between items-center">
                <span className="text-slate-500 font-medium">Road Access &amp; Plot</span>
                <span className="font-medium text-slate-700 text-right">
                  {bookingSuccess.roadAccess} · {bookingSuccess.plotStatus}
                </span>
              </div>
              {bookingSuccess.vdaStatus && (
                <div className="flex justify-between items-center">
                  <span className="text-slate-500 font-medium">VDA Map Status</span>
                  <span className="font-medium text-slate-700">{bookingSuccess.vdaStatus}</span>
                </div>
              )}
              <div className="flex justify-between items-center pt-2 border-t border-slate-200">
                <span className="text-emerald-700 font-semibold">Advance Payment Due</span>
                <span className="font-semibold text-emerald-700 bg-emerald-100/70 px-2.5 py-0.5 rounded-full text-xs">
                  ₹0 (Free Inspection)
                </span>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-2">
              <a
                href={whatsappUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="w-full sm:w-auto px-6 py-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-xs sm:text-sm transition-all shadow-md active:scale-95 text-center"
              >
                Send Booking on WhatsApp
              </a>
              <Link
                to="/services"
                className="w-full sm:w-auto px-6 py-3 rounded-xl bg-navy-950 hover:bg-brand-600 text-white font-semibold text-xs sm:text-sm transition-all shadow-md active:scale-95 text-center"
              >
                All Varanasi Services
              </Link>
              <button
                type="button"
                onClick={() => setBookingSuccess(null)}
                className="w-full sm:w-auto px-5 py-3 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 font-semibold text-xs sm:text-sm transition-all active:scale-95 cursor-pointer"
              >
                Edit / New Booking
              </button>
            </div>
          </div>
        ) : (
          /* Main Systematic Full-Page Booking Flow */
          <form onSubmit={handleBookNow} className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-start">
            {/* Left Column: 3 Systematic Steps (7 cols) */}
            <div className="lg:col-span-7 space-y-6">
              {/* STEP 1: Service Overview & Package Mode */}
              <section className="bg-white rounded-2xl p-5 sm:p-7 ring-1 ring-slate-200/80 space-y-5">
                <div className="flex items-start justify-between flex-wrap gap-3">
                  <div className="flex items-center gap-3.5">
                    <div
                      className="w-14 h-14 rounded-2xl flex items-center justify-center text-3xl shadow-xs border border-slate-200/80 shrink-0"
                      style={{ backgroundColor: service.bg }}
                    >
                      {renderServiceLogo(service.id, "w-8 h-8") || service.icon}
                    </div>
                    <div>
                      <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-brand-700 bg-orange-50 px-2 py-0.5 rounded-full mb-1">
                        Step 1 · Package Selection
                      </span>
                      <h1 className="text-xl sm:text-2xl font-bold text-navy-950 tracking-tight leading-tight">
                        {service.name}
                      </h1>
                      <p className="text-xs text-slate-500 font-medium mt-0.5">
                        {service.subtitle} · Varanasi ({selectedAreaObj.name})
                      </p>
                    </div>
                  </div>
                </div>

                {/* With Material vs Labour Only */}
                <div className="space-y-2 pt-2 border-t border-slate-100">
                  <label className="text-sm font-semibold text-slate-800 block">
                    Choose Execution Package
                  </label>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div
                      onClick={() => setPackageMode("with_material")}
                      className={`p-4 rounded-2xl border-2 cursor-pointer transition-all flex flex-col justify-between ${
                        packageMode === "with_material"
                          ? "border-brand-500 bg-orange-50/40 shadow-xs ring-1 ring-brand-500/20"
                          : "border-slate-200 hover:border-slate-300 bg-white"
                      }`}
                    >
                      <div>
                        <div className="flex items-center justify-between mb-1.5">
                          <span className="text-xs font-bold text-navy-950 flex items-center gap-1.5">
                            <PackageIcon className="h-4 w-4 text-brand-600" /> With Material
                          </span>
                          <span
                            className={`w-4 h-4 rounded-full border-2 flex items-center justify-center ${
                              packageMode === "with_material"
                                ? "border-brand-600 bg-brand-600"
                                : "border-slate-300"
                            }`}
                          >
                            {packageMode === "with_material" && (
                              <span className="w-1.5 h-1.5 rounded-full bg-white" />
                            )}
                          </span>
                        </div>
                        <p className="text-[11px] text-slate-600 font-medium leading-relaxed">
                          {service.withMaterialDesc}
                        </p>
                      </div>
                      <div className="mt-3 pt-2 border-t border-orange-200/40 flex items-center justify-between">
                        <span className="text-xs text-slate-500">Turnkey Rate</span>
                        <span className="text-xs font-bold text-brand-600 tabular-nums">
                          ₹{service.withMaterialRate.toLocaleString("en-IN")} / {service.unit}
                        </span>
                      </div>
                    </div>

                    <div
                      onClick={() => setPackageMode("without_material")}
                      className={`p-4 rounded-2xl border-2 cursor-pointer transition-all flex flex-col justify-between ${
                        packageMode === "without_material"
                          ? "border-brand-500 bg-orange-50/40 shadow-xs ring-1 ring-brand-500/20"
                          : "border-slate-200 hover:border-slate-300 bg-white"
                      }`}
                    >
                      <div>
                        <div className="flex items-center justify-between mb-1.5">
                          <span className="text-xs font-bold text-navy-950 flex items-center gap-1.5">
                            <HardHatIcon className="h-4 w-4 text-slate-600" /> Labour Only
                          </span>
                          <span
                            className={`w-4 h-4 rounded-full border-2 flex items-center justify-center ${
                              packageMode === "without_material"
                                ? "border-brand-600 bg-brand-600"
                                : "border-slate-300"
                            }`}
                          >
                            {packageMode === "without_material" && (
                              <span className="w-1.5 h-1.5 rounded-full bg-white" />
                            )}
                          </span>
                        </div>
                        <p className="text-[11px] text-slate-600 font-medium leading-relaxed">
                          {service.withoutMaterialDesc}
                        </p>
                      </div>
                      <div className="mt-3 pt-2 border-t border-orange-200/40 flex items-center justify-between">
                        <span className="text-xs text-slate-500">Labour Rate</span>
                        <span className="text-xs font-bold text-navy-950 tabular-nums">
                          ₹{service.withoutMaterialRate.toLocaleString("en-IN")} / {service.unit}
                        </span>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Highlights */}
                <div className="bg-slate-50 rounded-2xl p-4 border border-slate-200/70">
                  <span className="text-xs font-semibold text-slate-600 block mb-2.5">
                    Included in{" "}
                    {packageMode === "with_material"
                      ? service.withMaterialTitle
                      : service.withoutMaterialTitle}
                    :
                  </span>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {(packageMode === "with_material"
                      ? service.highlightsWith
                      : service.highlightsWithout
                    )?.map((item, idx) => (
                      <div key={idx} className="flex items-start gap-2 text-xs font-medium text-slate-700">
                        <CheckIcon className="h-4 w-4 text-emerald-600 shrink-0 mt-0.5" strokeWidth={2.4} />
                        <span className="leading-snug">{item}</span>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Choose Best Materials (Shown when With Material is selected) */}
                {packageMode === "with_material" && materialGroups.length > 0 && (
                  <div className="pt-3 border-t border-slate-100 space-y-4">
                    <div className="flex items-center justify-between flex-wrap gap-2">
                      <div>
                        <h3 className="text-sm font-bold text-navy-950">
                          Choose Best Materials &amp; Brands
                        </h3>
                        <p className="text-[11px] text-slate-500">
                          Pick your preferred top-tier brand for each material category.
                        </p>
                      </div>
                      <span className="text-[11px] font-semibold text-brand-700 bg-orange-50 px-2.5 py-1 rounded-full">
                        {selectedMaterialsList.length} selected
                      </span>
                    </div>

                    <div className="space-y-3.5">
                      {materialGroups.map((group) => {
                        const current = selectedMaterials[group.id];

                        return (
                          <div
                            key={group.id}
                            className="rounded-2xl border border-slate-200/80 bg-slate-50/70 p-3.5 space-y-2.5"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-xs font-bold text-navy-950">
                                {group.label}
                              </span>
                              {current?.choiceLabel && (
                                <span className="text-[11px] font-semibold text-brand-600 truncate max-w-[55%]">
                                  {current.choiceLabel}
                                </span>
                              )}
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                              {group.options.map((opt) => {
                                const isSelected = current?.choiceLabel === opt.choiceLabel;
                                return (
                                  <button
                                    key={opt.key}
                                    type="button"
                                    onClick={() =>
                                      handleSelectMaterial(group, {
                                        choiceLabel: opt.choiceLabel,
                                        spec: opt.spec,
                                      })
                                    }
                                    className={`p-2.5 rounded-xl border text-left transition-all flex items-center justify-between gap-2.5 cursor-pointer ${
                                      isSelected
                                        ? "border-brand-500 bg-white ring-2 ring-brand-500/20 shadow-xs"
                                        : "border-slate-200 bg-white hover:border-slate-300"
                                    }`}
                                  >
                                    <div className="flex items-center gap-2.5 min-w-0">
                                      {opt.image ? (
                                        <img
                                          src={opt.image}
                                          alt={opt.choiceLabel}
                                          className="w-8 h-8 rounded-lg object-cover bg-slate-100 shrink-0"
                                          loading="lazy"
                                        />
                                      ) : null}
                                      <div className="min-w-0">
                                        <span className="text-xs font-semibold text-navy-950 block truncate">
                                          {opt.choiceLabel}
                                        </span>
                                        {opt.spec && (
                                          <span className="text-[11px] text-slate-500 block truncate">
                                            {opt.spec}
                                          </span>
                                        )}
                                      </div>
                                    </div>
                                    <span
                                      className={`w-4 h-4 rounded-full border-2 flex items-center justify-center shrink-0 ${
                                        isSelected
                                          ? "border-brand-600 bg-brand-600"
                                          : "border-slate-300"
                                      }`}
                                    >
                                      {isSelected && (
                                        <span className="w-1.5 h-1.5 rounded-full bg-white" />
                                      )}
                                    </span>
                                  </button>
                                );
                              })}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}
              </section>

              {/* STEP 2: Scope & Project Estimator */}
              <section className="bg-white rounded-2xl p-5 sm:p-7 ring-1 ring-slate-200/80 space-y-5">
                <div>
                  <span className="inline-flex items-center text-[11px] font-semibold text-brand-700 bg-orange-50 px-2 py-0.5 rounded-full mb-1">
                    Step 2 · Scope &amp; Area Estimator
                  </span>
                  <h2 className="text-base sm:text-lg font-bold text-navy-950 tracking-tight">
                    Project Scope &amp; Built-up Area
                  </h2>
                </div>

                {/* Sub-Services */}
                {service.subServices?.length > 0 && (
                  <div className="space-y-2.5 pb-3 border-b border-slate-100">
                    <div className="flex items-center justify-between">
                      <label className="text-xs sm:text-sm font-semibold text-slate-800">
                        Select Work Type(s)
                      </label>
                      <span className="text-[11px] font-semibold text-brand-600">
                        Tap to toggle
                      </span>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {service.subServices.map((sub) => {
                        const isSelected = selectedSubServices.includes(sub);
                        return (
                          <button
                            key={sub}
                            type="button"
                            onClick={() => toggleSubService(sub)}
                            className={`px-3.5 py-2 rounded-xl text-xs font-semibold transition-all border flex items-center gap-1.5 active:scale-95 cursor-pointer ${
                              isSelected
                                ? "bg-navy-950 text-white border-navy-950 shadow-xs"
                                : "bg-slate-50 text-slate-700 border-slate-200 hover:bg-white"
                            }`}
                          >
                            {isSelected ? (
                              <CheckIcon className="h-3.5 w-3.5 text-emerald-400" strokeWidth={2.6} />
                            ) : (
                              <PlusIcon className="h-3.5 w-3.5 text-slate-400" />
                            )}
                            <span>{sub}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* Property Type */}
                <div className="space-y-2">
                  <label className="text-xs sm:text-sm font-semibold text-slate-800 block">
                    Property Type
                  </label>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                    {[
                      { id: "house", label: "Independent House", icon: HomeIcon },
                      { id: "flat", label: "Apartment / Flat", icon: FileTextIcon },
                      { id: "commercial", label: "Shop / Commercial", icon: StoreIcon },
                      { id: "plot", label: "Plot / Raw Site", icon: MapIcon },
                    ].map((t) => (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => setPropertyType(t.id)}
                        className={`p-3 rounded-2xl border text-center transition-all flex flex-col items-center gap-1.5 active:scale-95 cursor-pointer ${
                          propertyType === t.id
                            ? "border-brand-500 bg-orange-50/50 text-navy-950 font-semibold shadow-2xs"
                            : "border-slate-200 hover:border-slate-300 text-slate-600 font-medium bg-white"
                        }`}
                      >
                        <t.icon className="h-5 w-5" />
                        <span className="text-[11px] leading-tight">{t.label}</span>
                      </button>
                    ))}
                  </div>
                </div>

                {/* Floors */}
                <div className="space-y-2">
                  <label className="text-xs sm:text-sm font-semibold text-slate-800 block">
                    Number of Floors
                  </label>
                  <div className="grid grid-cols-4 gap-2">
                    {FLOOR_OPTIONS.map((fl) => (
                      <button
                        key={fl}
                        type="button"
                        onClick={() => setFloors(fl)}
                        className={`py-2 px-2 rounded-xl text-xs font-semibold border transition-all cursor-pointer ${
                          floors === fl
                            ? "bg-navy-950 text-white border-navy-950"
                            : "bg-slate-50 text-slate-700 border-slate-200 hover:bg-white"
                        }`}
                      >
                        {fl}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Area Input + Slider */}
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between">
                    <label className="text-xs sm:text-sm font-semibold text-slate-800">
                      Built-up / Work Area (Sq. Ft.)
                    </label>
                    <span className="text-xs font-bold text-brand-600 tabular-nums">
                      ₹{ratePerSqFt.toLocaleString("en-IN")} / {service.unit}
                    </span>
                  </div>

                  <div className="flex items-center gap-3">
                    <input
                      type="number"
                      min={service.minArea || 100}
                      max={100000}
                      step={50}
                      value={areaSqFt}
                      onChange={(e) => setAreaSqFt(Math.max(1, Number(e.target.value)))}
                      className="flex-1 px-4 py-3 rounded-xl border border-slate-200 text-sm font-bold text-navy-950 focus:outline-none focus:border-brand-500 bg-slate-50 focus:bg-white transition-colors tabular-nums"
                      placeholder="Enter sq.ft"
                    />
                    <span className="font-semibold text-slate-500 text-sm shrink-0">Sq. Ft.</span>
                  </div>

                  <input
                    type="range"
                    min={service.minArea || 300}
                    max={5000}
                    step={50}
                    value={Math.min(5000, Math.max(service.minArea || 300, Number(areaSqFt) || 500))}
                    onChange={(e) => setAreaSqFt(Number(e.target.value))}
                    className="w-full accent-brand-600 cursor-pointer"
                  />

                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-xs text-slate-500">Quick Pick:</span>
                    {presetAreas.map((preset) => (
                      <button
                        key={preset}
                        type="button"
                        onClick={() => setAreaSqFt(preset)}
                        className={`px-3 py-1 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                          Number(areaSqFt) === preset
                            ? "bg-navy-950 text-white shadow-xs"
                            : "bg-slate-100 hover:bg-slate-200 text-slate-700"
                        }`}
                      >
                        {preset.toLocaleString("en-IN")} sq.ft
                      </button>
                    ))}
                  </div>
                </div>
              </section>

              {/* STEP 3: Varanasi Site & Contact Details */}
              <section className="bg-white rounded-2xl p-5 sm:p-7 ring-1 ring-slate-200/80 space-y-5">
                <div className="flex items-center justify-between flex-wrap gap-2">
                  <div>
                    <span className="inline-flex items-center text-[11px] font-semibold text-brand-700 bg-orange-50 px-2 py-0.5 rounded-full mb-1">
                      Step 3 · Varanasi Site Details
                    </span>
                    <h2 className="text-base sm:text-lg font-bold text-navy-950 tracking-tight flex items-center gap-2">
                      <PinIcon className="h-[18px] w-[18px] text-brand-600" /> Varanasi Location &amp; Inspection
                    </h2>
                  </div>
                  <span className="px-3 py-1 rounded-xl bg-navy-950 text-white text-xs font-semibold">
                    City: Varanasi
                  </span>
                </div>

                {/* Varanasi Area + Pincode */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div className="sm:col-span-2 space-y-1">
                    <label className="text-xs font-semibold text-slate-700 block">
                      Varanasi Area / Locality *
                    </label>
                    <select
                      value={varanasiAreaId}
                      onChange={(e) => handleVaranasiAreaChange(e.target.value)}
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-xs font-semibold text-navy-950 focus:outline-none focus:border-brand-500 bg-slate-50 focus:bg-white cursor-pointer"
                    >
                      {varanasiServiceAreas.map((area) => (
                        <option key={area.id} value={area.id}>
                          {area.name} ({area.zone} · {area.pincode})
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="space-y-1">
                    <label className="text-xs font-semibold text-slate-700 block">
                      Varanasi Pincode *
                    </label>
                    <input
                      type="text"
                      maxLength={6}
                      value={sitePincode}
                      onChange={(e) => setSitePincode(e.target.value.replace(/\D/g, "").slice(0, 6))}
                      placeholder="221005"
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-xs font-bold text-navy-950 focus:outline-none focus:border-brand-500 bg-slate-50 focus:bg-white tabular-nums"
                    />
                  </div>
                </div>

                {/* Road / Gali Width (Crucial for Varanasi material delivery) */}
                <div className="space-y-2">
                  <label className="text-xs font-semibold text-slate-700 block">
                    Road / Gali Width at Site
                  </label>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                    {varanasiRoadAccessOptions.map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setRoadAccess(opt.id)}
                        className={`p-3 rounded-xl border text-left transition-all cursor-pointer ${
                          roadAccess === opt.id
                            ? "border-brand-500 bg-orange-50/50 text-navy-950"
                            : "border-slate-200 bg-white hover:border-slate-300 text-slate-700"
                        }`}
                      >
                        <span className="text-xs font-bold block">{opt.label}</span>
                        <span className="text-[11px] text-slate-500 block mt-0.5">{opt.note}</span>
                      </button>
                    ))}
                  </div>
                </div>

                {/* Plot Status & VDA Map Status */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-1">
                    <label className="text-xs font-semibold text-slate-700 block">
                      Current Site Status
                    </label>
                    <select
                      value={plotStatus}
                      onChange={(e) => setPlotStatus(e.target.value)}
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-xs font-semibold text-navy-950 focus:outline-none focus:border-brand-500 bg-slate-50 focus:bg-white cursor-pointer"
                    >
                      {varanasiPlotStatusOptions.map((opt) => (
                        <option key={opt.id} value={opt.id}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  {showVdaField && (
                    <div className="space-y-1">
                      <label className="text-xs font-semibold text-slate-700 block">
                        VDA / Nagar Nigam Map Status
                      </label>
                      <select
                        value={vdaStatus}
                        onChange={(e) => setVdaStatus(e.target.value)}
                        className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-xs font-semibold text-navy-950 focus:outline-none focus:border-brand-500 bg-slate-50 focus:bg-white cursor-pointer"
                      >
                        {varanasiAuthorityOptions.map((opt) => (
                          <option key={opt.id} value={opt.id}>
                            {opt.label}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}
                </div>

                {/* Customer Name & Phone */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-slate-100">
                  <div className="space-y-1">
                    <label className="text-xs font-semibold text-slate-700 block">Full Name *</label>
                    <input
                      type="text"
                      required
                      placeholder="e.g. Rahul Sharma"
                      value={customerName}
                      onChange={(e) => setCustomerName(e.target.value)}
                      className="w-full px-4 py-2.5 rounded-xl border border-slate-200 text-xs font-semibold text-navy-950 focus:outline-none focus:border-brand-500 bg-slate-50 focus:bg-white"
                    />
                  </div>

                  <div className="space-y-1">
                    <label className="text-xs font-semibold text-slate-700 block">
                      Mobile / WhatsApp Number *
                    </label>
                    <input
                      type="tel"
                      required
                      maxLength={10}
                      placeholder="10-digit Mobile Number"
                      value={customerPhone}
                      onChange={(e) =>
                        setCustomerPhone(e.target.value.replace(/\D/g, "").slice(0, 10))
                      }
                      className="w-full px-4 py-2.5 rounded-xl border border-slate-200 text-xs font-semibold text-navy-950 focus:outline-none focus:border-brand-500 bg-slate-50 focus:bg-white tabular-nums"
                    />
                  </div>
                </div>

                {/* Exact Site Address */}
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-slate-700 block">
                    Plot / House Address &amp; Landmark in Varanasi *
                  </label>
                  <input
                    type="text"
                    required
                    placeholder={`e.g. Plot No. 42, Near Shiv Mandir, ${selectedAreaObj.name}, Varanasi`}
                    value={siteAddress}
                    onChange={(e) => setSiteAddress(e.target.value)}
                    className="w-full px-4 py-2.5 rounded-xl border border-slate-200 text-xs font-semibold text-navy-950 focus:outline-none focus:border-brand-500 bg-slate-50 focus:bg-white"
                  />
                </div>

                {/* Visit Date & Slot */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-1">
                    <label className="text-xs font-semibold text-slate-700 block">
                      Preferred Site Visit Date
                    </label>
                    <input
                      type="date"
                      value={preferredDate}
                      min={new Date().toISOString().split("T")[0]}
                      onChange={(e) => setPreferredDate(e.target.value)}
                      className="w-full px-4 py-2.5 rounded-xl border border-slate-200 text-xs font-semibold text-navy-950 focus:outline-none focus:border-brand-500 bg-slate-50 focus:bg-white"
                    />
                  </div>

                  <div className="space-y-1">
                    <label className="text-xs font-semibold text-slate-700 block">Time Slot</label>
                    <select
                      value={preferredTime}
                      onChange={(e) => setPreferredTime(e.target.value)}
                      className="w-full px-4 py-2.5 rounded-xl border border-slate-200 text-xs font-semibold text-navy-950 focus:outline-none focus:border-brand-500 bg-slate-50 focus:bg-white cursor-pointer"
                    >
                      <option value="10:00 AM - 01:00 PM">Morning (10:00 AM - 01:00 PM)</option>
                      <option value="02:00 PM - 05:00 PM">Afternoon (02:00 PM - 05:00 PM)</option>
                      <option value="05:00 PM - 08:00 PM">Evening (05:00 PM - 08:00 PM)</option>
                    </select>
                  </div>
                </div>

                {/* Special Notes */}
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-slate-700 block">
                    Additional Notes (Optional)
                  </label>
                  <textarea
                    rows={2}
                    value={specialNotes}
                    onChange={(e) => setSpecialNotes(e.target.value)}
                    placeholder="e.g. Need VDA map + boundary wall + borewell/septic tank planning..."
                    className="w-full px-4 py-2.5 rounded-xl border border-slate-200 text-xs font-medium text-navy-950 focus:outline-none focus:border-brand-500 bg-slate-50 focus:bg-white"
                  />
                </div>
              </section>
            </div>

            {/* Right Column: Sticky Varanasi Estimate & Book CTA (5 cols) */}
            <aside className="lg:col-span-5 sticky top-24 space-y-4">
              <div className="bg-white rounded-3xl p-5 sm:p-7 shadow-lg border border-slate-200/90 space-y-5">
                <div className="border-b border-slate-100 pb-3 flex items-start justify-between gap-2">
                  <div>
                    <span className="text-xs font-semibold text-brand-700 block">
                      Varanasi Estimate Summary
                    </span>
                    <h3 className="text-lg font-bold text-navy-950">Project &amp; Budget</h3>
                  </div>
                  <span className="px-2.5 py-1 rounded-lg bg-slate-100 text-navy-950 text-[11px] font-semibold">
                    {selectedAreaObj.name}
                  </span>
                </div>

                <div className="space-y-3 text-xs sm:text-sm">
                  <div className="flex justify-between items-center text-slate-600">
                    <span>Service</span>
                    <span className="font-bold text-navy-950">{service.name}</span>
                  </div>
                  <div className="flex justify-between items-center text-slate-600">
                    <span>Package</span>
                    <span className="font-bold text-navy-950">
                      {packageMode === "with_material" ? "With material" : "Labour only"}
                    </span>
                  </div>
                  <div className="flex justify-between items-center text-slate-600">
                    <span>Rate</span>
                    <span className="font-bold text-navy-950 tabular-nums">
                      ₹{ratePerSqFt.toLocaleString("en-IN")} / {service.unit}
                    </span>
                  </div>
                  <div className="flex justify-between items-center text-slate-600">
                    <span>Floors &amp; Area</span>
                    <span className="font-bold text-navy-950 tabular-nums">
                      {floors} · {Number(areaSqFt).toLocaleString("en-IN")} {service.unit}
                    </span>
                  </div>
                  <div className="flex justify-between items-center text-slate-600">
                    <span>Varanasi Zone</span>
                    <span className="font-semibold text-navy-950">
                      {selectedAreaObj.name} ({sitePincode || selectedAreaObj.pincode})
                    </span>
                  </div>

                  {packageMode === "with_material" && selectedMaterialsList.length > 0 && (
                    <div className="pt-2 border-t border-slate-100 space-y-1.5">
                      <span className="text-[11px] font-semibold text-slate-500 block">
                        Selected Materials
                      </span>
                      <div className="flex flex-wrap gap-1">
                        {selectedMaterialsList.map((m, idx) => (
                          <span
                            key={idx}
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-orange-50 text-navy-950 border border-orange-200/70 text-[11px] font-medium"
                          >
                            {m.choiceLabel}
                          </span>
                        ))}
                      </div>
                    </div>
                  )}

                  <div className="pt-3 border-t border-slate-200/80 flex justify-between items-baseline">
                    <div>
                      <span className="text-xs font-bold text-slate-500 block">
                        Total Estimated Cost
                      </span>
                      <span className="text-[11px] text-slate-400 font-medium">
                        Final BOQ after Varanasi site survey
                      </span>
                    </div>
                    <span className="text-2xl font-bold text-navy-950 tracking-tight tabular-nums">
                      ₹{estimatedCost.toLocaleString("en-IN")}
                    </span>
                  </div>

                  <div className="p-3.5 rounded-2xl bg-emerald-50/80 border border-emerald-200/80 flex items-center justify-between">
                    <div>
                      <span className="text-xs font-semibold text-emerald-900 block">
                        Advance Due Today
                      </span>
                      <span className="text-[11px] font-semibold text-emerald-700">
                        Zero token fee · Free Varanasi site visit
                      </span>
                    </div>
                    <span className="text-base font-bold text-emerald-700">₹0</span>
                  </div>
                </div>

                <div className="space-y-2 pt-2 border-t border-slate-100 text-[11px] font-medium text-slate-500">
                  <div className="flex items-center gap-2">
                    <ShieldCheckIcon className="h-4 w-4 text-emerald-600 shrink-0" />
                    <span>100% Milestone-Based Payment Protection</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <HardHatIcon className="h-4 w-4 text-slate-500 shrink-0" />
                    <span>Verified Varanasi civil engineers &amp; mistries</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <FileTextIcon className="h-4 w-4 text-slate-500 shrink-0" />
                    <span>Written BOQ &amp; material grade specs after survey</span>
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="w-full py-4 px-6 rounded-2xl bg-navy-950 hover:bg-brand-600 text-white font-semibold text-sm tracking-wide shadow-xl active:scale-[0.98] transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
                >
                  {isSubmitting ? (
                    <span>Scheduling Varanasi Visit...</span>
                  ) : (
                    <>
                      <span>Book Free Varanasi Site Visit</span>
                      <span className="text-base">→</span>
                    </>
                  )}
                </button>
              </div>
            </aside>
          </form>
        )}
      </main>

      <Footer />
    </div>
  );
}
