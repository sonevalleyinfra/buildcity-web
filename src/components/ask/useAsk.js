import { useCallback, useEffect, useRef, useState } from "react";
import { authFetch } from "../../config/authFetch";
import { useAuth } from "../../context/AuthContext";
import { useRegion } from "../../context/RegionContext";
import { answered, forgetTurns, saveTurns, savedTurns, turnsToSend } from "../../utils/askTurns";
import { photoToSend } from "./photo";

const PATH = "/api/v1/assistant";
const LONGEST_MS = 100000; // the server gives up after 90 seconds
const LOST = "The answer didn't come through. Please try again.";
const TOO_SLOW = "This is taking too long. Please try again.";

/**
 * The conversation with the assistant and the way to go on with it.
 * turns: see utils/askTurns.js. asking: a question is on its way. problem: { text, login } of the last try, login when
 * logging in helps. stop() takes the question back and returns it, so that it can be changed.
 */
export default function useAsk() {
  const { region } = useRegion();
  const { user } = useAuth();
  const [turns, setTurns] = useState(savedTurns);
  const [asking, setAsking] = useState(false);
  const [problem, setProblem] = useState(null);
  const now = useRef({ turns, regionId: region?.id });
  now.current.regionId = region?.id;
  const request = useRef(null);

  const keep = useCallback((next) => {
    now.current.turns = next;
    setTurns(next);
    saveTurns(next);
  }, []);

  const leave = useCallback(() => {
    request.current?.abort();
    request.current = null;
    setAsking(false);
  }, []);
  useEffect(() => () => request.current?.abort(), []);

  const send = useCallback(async (all) => {
    const { preview } = all.at(-1);
    const control = new AbortController();
    request.current = control;
    keep(all);
    setAsking(true);
    setProblem(null);
    let isLate = false;
    const timer = setTimeout(() => { isLate = true; control.abort(); }, LONGEST_MS);
    let outcome;
    try {
      const body = JSON.stringify({ turns: turnsToSend(all), regionId: now.current.regionId, ...(preview ? { photo: photoToSend(preview) } : {}) });
      const response = await authFetch(PATH, { method: "POST", body, signal: control.signal });
      const reply = await response.json().catch(() => null);
      outcome = response.ok && reply?.answer ? { answer: reply.answer } : { text: reply?.error || LOST, login: Boolean(reply?.login) };
    } catch (error) {
      outcome = { text: isLate ? TOO_SLOW : error.message || LOST, login: false };
    }
    clearTimeout(timer);
    if (request.current !== control) return; // stopped, or another question since
    request.current = null;
    setAsking(false);
    if (outcome.answer) keep([...all, { role: "assistant", answer: outcome.answer }]);
    else setProblem(outcome);
  }, [keep]);

  const ask = useCallback(({ text = "", photo = null }) => {
    if (request.current || (!text.trim() && !photo)) return;
    send([...answered(now.current.turns), { role: "user", text: text.trim(), ...(photo ? { photo: true, preview: photo } : {}) }]);
  }, [send]);

  const again = useCallback(() => {
    if (!request.current && now.current.turns.at(-1)?.role === "user") send(now.current.turns);
  }, [send]);

  const stop = useCallback(() => {
    leave();
    const question = now.current.turns.at(-1);
    keep(answered(now.current.turns));
    return question?.role === "user" ? { text: question.text, photo: question.preview || null } : null;
  }, [keep, leave]);

  const startOver = useCallback(() => {
    leave();
    setProblem(null);
    now.current.turns = [];
    setTurns([]);
    forgetTurns();
  }, [leave]);

  // Logged out, also by an expired login: the next person at this screen starts afresh. Logging in keeps the conversation.
  const wasIn = useRef(Boolean(user));
  useEffect(() => {
    if (wasIn.current && !user) startOver();
    wasIn.current = Boolean(user);
  }, [user, startOver]);

  return { turns, asking, problem, ask, again, stop, startOver };
}
