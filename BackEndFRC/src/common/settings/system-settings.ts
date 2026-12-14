export const ORDER_CANCELLATION_CUTOFF = "order.cancellation_cutoff_minutes";
export const PRIVATE_FILE_RETENTION = "private_file.retention_days";

export const editableSettings = {
  [ORDER_CANCELLATION_CUTOFF]: { minimum: 0, maximum: 1440, defaultValue: 30 },
  [PRIVATE_FILE_RETENTION]: { minimum: 1, maximum: 3650, defaultValue: 365 },
} as const;

export type EditableSettingKey = keyof typeof editableSettings;
export const editableSettingKeys = [ORDER_CANCELLATION_CUTOFF, PRIVATE_FILE_RETENTION] as const;

export function isEditableSettingKey(key: string): key is EditableSettingKey {
  return Object.hasOwn(editableSettings, key);
}

export function isEditableSettingValue(key: EditableSettingKey, value: unknown): value is number {
  const { minimum, maximum } = editableSettings[key];
  return typeof value === "number" && Number.isInteger(value) && value >= minimum && value <= maximum;
}

export function effectiveSettingValue(key: EditableSettingKey, value: unknown): number {
  return isEditableSettingValue(key, value) ? value : editableSettings[key].defaultValue;
}
