// §14.8 / §14.9 — produtos e upload da imagem (media). Preço sempre em centavos (D-08).
import { api } from '../../../lib/api';

import type {
  MediaDTO,
  Paginated,
  ProductCategoryDTO,
  ProductDTO,
  ProductInput,
  ProductListQuery,
  ProductUpdateInput,
} from '@mini-saas/shared';

type Data<T> = { data: T };

export async function listProducts(
  query: Partial<ProductListQuery>,
): Promise<Paginated<ProductDTO>> {
  const response = await api.get<Paginated<ProductDTO>>('/products', { params: query });
  return response.data;
}

export async function getProduct(id: string): Promise<ProductDTO> {
  const response = await api.get<Data<ProductDTO>>(`/products/${id}`);
  return response.data.data;
}

export async function listCategories(): Promise<ProductCategoryDTO[]> {
  const response = await api.get<Data<ProductCategoryDTO[]>>('/products/categories');
  return response.data.data;
}

export async function createProduct(input: ProductInput): Promise<ProductDTO> {
  const response = await api.post<Data<ProductDTO>>('/products', input);
  return response.data.data;
}

export async function updateProduct(id: string, input: ProductUpdateInput): Promise<ProductDTO> {
  const response = await api.patch<Data<ProductDTO>>(`/products/${id}`, input);
  return response.data.data;
}

export async function deleteProduct(id: string): Promise<void> {
  await api.delete(`/products/${id}`);
}

/** Upload da imagem (`kind=product_image`) com progresso; a media fica órfã até o produto salvar. */
export async function uploadProductImage(
  file: File,
  onProgress: (percent: number) => void,
  signal?: AbortSignal,
): Promise<MediaDTO> {
  const body = new FormData();
  body.append('kind', 'product_image');
  body.append('file', file);
  const response = await api.post<Data<MediaDTO>>('/media', body, {
    signal,
    timeout: 0,
    onUploadProgress: (event) => {
      if (event.total) onProgress((event.loaded / event.total) * 100);
    },
  });
  return response.data.data;
}
