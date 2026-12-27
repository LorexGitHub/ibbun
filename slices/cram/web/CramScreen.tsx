import { Navigate, useLocation, useNavigate } from "react-router";
import { askedFor, hand, handedIn } from "./choice.ts";
import { createCramClient, type CramClient } from "./client.ts";
import { Picker } from "./Picker.tsx";
import { Practice } from "./Practice.tsx";
import "./cram.css";

const PICK = "/cram";
const PRACTISE = "/cram/practice";

const defaultClient = createCramClient();

type Props = { client?: CramClient };

export const CramScreen = ({ client = defaultClient }: Props) => {
  const { search, state } = useLocation();
  const navigate = useNavigate();
  const linked = askedFor(search);
  if (linked.items.length > 0) return <Navigate replace to={PRACTISE + search} />;
  return <Picker client={client} problem={linked.error} before={handedIn(state)} onStart={(items) => navigate(PRACTISE, { state: hand(items) })} />;
};

export const PracticeScreen = ({ client = defaultClient }: Props) => {
  const { key, search, state } = useLocation();
  const navigate = useNavigate();
  const handed = handedIn(state);
  const items = handed.length > 0 ? handed : askedFor(search).items;
  if (items.length === 0) return <Navigate replace to={PICK + search} />;
  return <Practice key={key} items={items} client={client} onMore={(practised) => navigate(PICK, { state: hand(practised) })} />;
};
