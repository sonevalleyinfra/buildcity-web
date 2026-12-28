import { useEffect, useId, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "../../context/AuthContext";
import SlideSheet from "../ui/SlideSheet";
import CustomerAuth from "./CustomerAuth";

/** The login sheet. It is open while the current history entry asks for it: see useOpenLogin. */
export default function LoginSheet() {
  const { user } = useAuth();
  const { key, state } = useLocation();
  const navigate = useNavigate();
  const headingId = useId();
  const request = state?.loginSheet;

  // What is on screen, kept while the sheet slides away. Someone who comes forward to this step already logged in
  // has nothing to do here; someone who logs in here still has the details form to see.
  const [visit, setVisit] = useState(null);
  const [step, setStep] = useState("phone");
  if (request && visit?.key !== key) {
    setVisit({ key, request, guest: !user });
    setStep("phone");
  }
  const open = Boolean(request && visit?.key === key && visit.guest);

  const left = useRef(null); // the visit that has been left, so a second tap can't go back twice
  useEffect(() => {
    if (open) return;
    left.current = null;
    if (user) setVisit((v) => v && { ...v, guest: false });
  }, [open, user]);
  const leave = (loggedIn) => {
    if (!open || left.current === key) return;
    left.current = key;
    const { redirect, state: carried } = visit.request;
    if (loggedIn && redirect) navigate(redirect, { replace: true, state: carried });
    else navigate(-1);
  };
  // Closing the details form means "later": the customer is logged in and goes on
  const loggedIn = step === "details" || step === "done";

  return (
    <SlideSheet open={open} onClose={() => leave(loggedIn)} backdropCloses={step === "phone"} labelledBy={headingId} ownsBack>
      {visit && <CustomerAuth key={visit.key} headingId={headingId} onStep={setStep} onDone={() => leave(true)} />}
    </SlideSheet>
  );
}
