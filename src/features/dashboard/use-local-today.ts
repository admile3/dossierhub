"use client";
import { useEffect, useState } from "react";
import { localToday } from "@/features/calendar/dates";
export function useLocalToday() {
  const [today, setToday] = useState("");
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    const refresh = () => {
      setToday(localToday(new Date()));
      clearTimeout(timer);
      const next = new Date();
      next.setHours(24, 0, 0, 0);
      timer = setTimeout(
        refresh,
        Math.max(1000, next.getTime() - Date.now() + 50),
      );
    };
    refresh();
    window.addEventListener("focus", refresh);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("focus", refresh);
    };
  }, []);
  return today;
}
