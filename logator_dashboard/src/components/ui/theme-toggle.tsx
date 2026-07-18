import { Moon, Sun } from "lucide-react";
import { useEffect, useState } from "react";

import { Button } from "./button";

type Theme = "light" | "dark";

function currentTheme(): Theme {
  return (document.documentElement.dataset.theme as Theme) ?? "light";
}

export function ThemeToggle() {
  const [theme, setTheme] = useState<Theme>(currentTheme);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    localStorage.setItem("logator.theme", theme);
  }, [theme]);

  const next = theme === "dark" ? "light" : "dark";

  return (
    <Button
      variant="ghost"
      size="icon"
      onClick={() => setTheme(next)}
      aria-label={`Switch to ${next} theme`}
      title={`Switch to ${next} theme`}
    >
      {theme === "dark" ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
    </Button>
  );
}
