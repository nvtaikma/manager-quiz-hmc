import { Card, CardContent, CardTitle, CardHeader } from "@/components/ui/card";
import { StudentManager } from "./components/StudentManager";

import { API_BASE_URL } from "@/contants/api";
import { fetchApi } from "@/lib/api";

import { BackButton } from "./components/BackButton";

export default async function ProductStudentsPage({
  params,
}: {
  params: Promise<{ productId: string }>;
}) {
  const resolvedParams = await params;

  const fetchProduct = async () => {
    const response = await fetchApi(`/products/${resolvedParams.productId}`
    );
    const { data: product } = await response.json();
    return product;
  };
  const product = await fetchProduct();
  return (
    <Card className="w-full mx-auto">
      <CardHeader className="p-4 sm:p-6">
        <CardTitle className="text-xl sm:text-3xl font-bold space-y-1">
          <div className="flex items-center justify-between gap-2">
            <div className="truncate">Danh sách sinh viên</div>
            <BackButton />
          </div>
          <div className="text-base sm:text-xl font-semibold text-muted-foreground break-words">
            {product.name}
          </div>
        </CardTitle>
      </CardHeader>
      <CardContent className="p-3 sm:p-6 pt-0 sm:pt-0">
        <StudentManager productId={resolvedParams.productId} />
      </CardContent>
    </Card>
  );
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ productId: string }>;
}) {
  const resolvedParams = await params;
  return {
    title: `Quản lý sinh viên - ${resolvedParams.productId}`,
  };
}
