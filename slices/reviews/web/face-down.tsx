import { createContext, useContext, useState, type ReactNode } from "react";

const FaceDown = createContext<{ down: boolean; turn: () => void }>({ down: false, turn: () => undefined });

export const FaceDownProvider = ({ children }: { children: ReactNode }) => {
  const [down, setDown] = useState(false);
  return <FaceDown value={{ down, turn: () => setDown((now) => !now) }}>{children}</FaceDown>;
};

export const useFaceDown = () => useContext(FaceDown);
