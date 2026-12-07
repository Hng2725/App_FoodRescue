import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { createBrowserRouter, RouterProvider } from "react-router-dom";
import { ThemeProvider } from "./shared/theme/ThemeContext";
import { routes } from "./app/routes";
import "./app/styles.css";

const root = document.getElementById("root");
if (root === null) throw new Error("Missing application root");

createRoot(root).render(
  <StrictMode>
    <ThemeProvider><RouterProvider router={createBrowserRouter(routes)} /></ThemeProvider>
  </StrictMode>,
);
