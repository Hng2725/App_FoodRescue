import {useState} from 'react';
import {StyleSheet, Text, View} from 'react-native';
import Paperclip from '@frc-icons/paperclip';
import {errorMessage} from '../api/envelope';
import {pickAndUpload, type FileCategory, type UploadedFile} from '../files/upload-file';
import {colors} from '../theme/tokens';
import {Button} from './components';

export function UploadField({label, category, onUploaded}: {
  label: string;
  category: FileCategory;
  onUploaded(file: UploadedFile): void;
}) {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [fileName, setFileName] = useState('');

  async function select() {
    setMessage('');
    setBusy(true);
    try {
      const file = await pickAndUpload(category);
      if (file) {
        setFileName(file.originalName);
        onUploaded(file);
      }
    } catch (error) {
      setMessage(errorMessage(error));
    } finally {
      setBusy(false);
    }
  }

  return <View style={styles.field}>
    <Button label={label} icon={<Paperclip size={17} color={colors.primary} />} onPress={select} busy={busy} variant="secondary" />
    {fileName ? <Text style={styles.name}>{fileName}</Text> : null}
    {message ? <Text accessibilityLiveRegion="polite" style={styles.error}>{message}</Text> : null}
  </View>;
}

const styles = StyleSheet.create({
  field: {gap: 6}, name: {color: colors.muted}, error: {color: colors.danger},
});
