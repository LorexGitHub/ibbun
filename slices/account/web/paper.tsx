import { useEffect, useState, type ReactNode } from "react";
import { useNavigate } from "react-router";
import type { CurrentLearner } from "@ibbun/learner/client";
import { useClient } from "./client.ts";

export const Paper = ({ title, wide = false, children }: { title: string; wide?: boolean; children: ReactNode }) => (
  <section className="account-paper" data-wide={wide || undefined} aria-label={title}>
    <h2>{title}</h2>
    {children}
  </section>
);

export const useLearner = () => {
  const client = useClient();
  const navigate = useNavigate();
  const [learner, setLearner] = useState<CurrentLearner | null>(null);
  useEffect(() => {
    void client.session().then((r) => (r.ok && r.data ? setLearner(r.data) : navigate("/login")));
  }, [client]);
  return learner;
};
