import { RouterProvider } from "react-router/dom";

import { Providers } from "@/components/provider";
import { Toaster } from "@/components/ui/sonner";

import { router } from "./router";

export function App() {
  return (
    <Providers>
      <RouterProvider router={router} />
      <Toaster />
    </Providers>
  );
}
