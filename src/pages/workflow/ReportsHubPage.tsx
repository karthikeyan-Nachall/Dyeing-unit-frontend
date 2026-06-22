import Header from '../../components/Header';
import ReportsManagement from '../ReportsManagement';

export default function ReportsHubPage() {
  return (
    <>
      <Header breadcrumbs={[{ label: 'Reports', active: true }]} showSearch={false} />
      <ReportsManagement />
    </>
  );
}
