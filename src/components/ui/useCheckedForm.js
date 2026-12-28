import { useEffect, useRef, useState } from "react";

// Leaving a field shows what is wrong with it, and that moves everything below it. Shown at once, it would move the
// button away under the finger that is just tapping it, and the tap would be lost.
const LEAVE_WAIT_MS = 250;

/**
 * A form that says under each field what is wrong with it: when the field is left, and for all of them when it is sent.
 * A problem goes away as soon as it is solved, also when that happens in another field.
 * problemsOf(values) returns { field: text }, "" where it is fine, in the order the fields have on the page.
 * Spread field(name) on an <AuthField>, give the <form> formRef, and call check() before sending: it returns the values,
 * or null after putting the cursor into the first wrong field.
 */
export default function useCheckedForm(start, problemsOf) {
  const [values, setValues] = useState(start);
  const [shown, setShown] = useState({}); // the fields whose problem may be seen
  const formRef = useRef(null);
  const waiting = useRef(null);
  useEffect(() => () => clearTimeout(waiting.current), []);

  const found = problemsOf(values);
  const problems = Object.fromEntries(Object.entries(found).filter(([name]) => shown[name]));

  const showAll = (now) => {
    clearTimeout(waiting.current);
    setShown(Object.fromEntries(Object.keys(now).map((name) => [name, true])));
  };
  const set = (name, value) => {
    clearTimeout(waiting.current);
    setValues((v) => ({ ...v, [name]: value }));
    setShown((s) => (s[name] ? { ...s, [name]: false } : s));
  };
  const leave = (name) => {
    clearTimeout(waiting.current);
    if (!String(values[name] ?? "").trim()) return;
    waiting.current = setTimeout(() => setShown((s) => ({ ...s, [name]: true })), LEAVE_WAIT_MS);
  };
  return {
    formRef,
    values,
    problems,
    set,
    field: (name) => ({ name, value: values[name] ?? "", error: problems[name], onChange: (e) => set(name, e.target.value), onBlur: () => leave(name) }),
    /** Start again with other values; showProblems: say at once what is wrong with them */
    reset(next, showProblems = false) {
      setValues(next);
      showAll(showProblems ? problemsOf(next) : {});
    },
    check() {
      showAll(found);
      const first = Object.keys(found).find((name) => found[name]);
      if (!first) return values;
      formRef.current?.elements[first]?.focus();
      return null;
    },
  };
}
