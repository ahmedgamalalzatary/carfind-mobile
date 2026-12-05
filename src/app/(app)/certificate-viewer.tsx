import { useLocalSearchParams } from 'expo-router';

import { CertificateViewer } from '@/features/certificates/CertificateViewer';

export default function Page() {
  const { id = '', name = '' } = useLocalSearchParams<{ id: string; name: string }>();
  return <CertificateViewer id={id} name={name} />;
}
