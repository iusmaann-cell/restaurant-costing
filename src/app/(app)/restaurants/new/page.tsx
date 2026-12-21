import { PageHeader } from "@/components/PageHeader";
import { RestaurantForm } from "@/components/RestaurantForm";

export default function NewRestaurantPage() {
  return (
    <>
      <PageHeader title="Add restaurant" />
      <RestaurantForm />
    </>
  );
}
