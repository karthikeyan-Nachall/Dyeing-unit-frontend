import Header from '../../components/Header';
import DeliveryManagement from '../DeliveryManagement';

export default function DeliveryHubPage() {
  return (
    <>
      <Header breadcrumbs={[{ label: 'Delivery', active: true }]} showSearch={false} />
      <DeliveryManagement />
    </>
  );
}
