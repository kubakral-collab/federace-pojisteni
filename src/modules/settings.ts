export type SettingsModule = {
  id: "font-size" | "tariffs" | "payments" | "email" | "receipts" | "updates" | "insurers" | "diagnostics" | "backups";
  label: string;
  enabled: boolean;
};

export const SETTINGS_MODULES: SettingsModule[] = [
  { id: "font-size", label: "Velikost písma", enabled: true },
  { id: "tariffs", label: "Sazby pojistného", enabled: true },
  { id: "payments", label: "Platební údaje", enabled: true },
  { id: "email", label: "E-mail (SMTP)", enabled: true },
  { id: "receipts", label: "Doklady o zaplacení", enabled: true },
  { id: "updates", label: "Aktualizace", enabled: true },
  { id: "insurers", label: "Pojišťovny", enabled: true },
  { id: "diagnostics", label: "Diagnostika", enabled: true },
  { id: "backups", label: "Správa záloh", enabled: true },
];
