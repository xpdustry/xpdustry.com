import { createServerFn } from "@tanstack/react-start";
import { services } from "./server/services";

export const getLiveData = createServerFn({ method: "GET" }).handler(() => services().live);

export const getHomeStatus = createServerFn({ method: "GET" }).handler(() => {
  const { live, team } = services();
  return { live, team };
});
