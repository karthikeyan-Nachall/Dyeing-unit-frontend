import Header from '../../components/Header';
import JobSection from '../JobSection';

export default function ProductionHubPage() {
  return (
    <>
      <Header
        breadcrumbs={[{ label: 'Production', active: true }]}
        showSearch={false}
      />
      <JobSection embedded />
    </>
  );
}
