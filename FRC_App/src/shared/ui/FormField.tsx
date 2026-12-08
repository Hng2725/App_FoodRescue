import {createContext, useContext, type PropsWithChildren} from 'react';
import {StyleSheet, Text, TextInput, View, type TextInputProps} from 'react-native';
import {colors} from '../theme/tokens';

const FieldContext = createContext({label: '', error: ''});

function FormFieldRoot({label, error = '', children}: PropsWithChildren<{label: string; error?: string}>) {
  return <FieldContext.Provider value={{label, error}}><View style={styles.field}>{children}</View></FieldContext.Provider>;
}
function Label() {
  return <Text style={styles.label}>{useContext(FieldContext).label}</Text>;
}
function Control(props: TextInputProps) {
  const {label, error} = useContext(FieldContext);
  return <TextInput {...props} accessibilityLabel={label} placeholderTextColor={colors.muted}
    style={[styles.control, error ? styles.invalid : null, props.style]} />;
}
function ErrorLabel() {
  const {error} = useContext(FieldContext);
  return error ? <Text accessibilityLiveRegion="polite" style={styles.error}>{error}</Text> : null;
}

export const FormField = Object.assign(FormFieldRoot, {Label, Control, Error: ErrorLabel});

const styles = StyleSheet.create({
  field: {gap: 6},
  label: {color: colors.text, fontSize: 14, fontWeight: '700'},
  control: {color: colors.text, backgroundColor: colors.surface, minHeight: 52, borderWidth: 1, borderColor: colors.border, borderRadius: 13, paddingHorizontal: 14, paddingVertical: 10, fontSize: 16},
  invalid: {borderColor: colors.danger},
  error: {color: colors.danger, fontSize: 13},
});
