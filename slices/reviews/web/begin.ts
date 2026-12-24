import { useHome } from "@ibbun/ui";

export const useBegin = () => {
  const { begin } = useHome();
  return () => begin("/reviews");
};
