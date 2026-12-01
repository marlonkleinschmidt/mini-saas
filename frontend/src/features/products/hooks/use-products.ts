import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { tenantKeys } from '../../settings/api/keys';
import { productKeys } from '../api/keys';
import {
  createProduct,
  deleteProduct,
  getProduct,
  listCategories,
  listProducts,
  updateProduct,
} from '../api/products';

import type { ProductDTO, ProductListQuery, ProductUpdateInput } from '@mini-saas/shared';

// §21.4 — produtos ficam frescos por 5 min (as URLs assinadas das imagens valem 15 min).
const PRODUCTS_STALE_TIME = 5 * 60_000;

export function useProducts(filters: Partial<ProductListQuery>) {
  return useQuery({
    queryKey: productKeys.list(filters),
    queryFn: () => listProducts(filters),
    staleTime: PRODUCTS_STALE_TIME,
    placeholderData: keepPreviousData,
  });
}

export function useProduct(id: string) {
  return useQuery({
    queryKey: productKeys.detail(id),
    queryFn: () => getProduct(id),
    staleTime: PRODUCTS_STALE_TIME,
  });
}

export function useCategories() {
  return useQuery({
    queryKey: productKeys.categories(),
    queryFn: listCategories,
    staleTime: PRODUCTS_STALE_TIME,
  });
}

/** Listas, categorias e o total da empresa mudam com qualquer escrita. */
function useInvalidateCatalog() {
  const queryClient = useQueryClient();
  return async (product?: ProductDTO) => {
    if (product) queryClient.setQueryData(productKeys.detail(product.id), product);
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: productKeys.lists() }),
      queryClient.invalidateQueries({ queryKey: productKeys.categories() }),
      queryClient.invalidateQueries({ queryKey: tenantKeys.all }),
    ]);
  };
}

export function useCreateProduct() {
  const invalidate = useInvalidateCatalog();
  return useMutation({ mutationFn: createProduct, onSuccess: (product) => invalidate(product) });
}

export function useUpdateProduct() {
  const invalidate = useInvalidateCatalog();
  return useMutation({
    mutationFn: ({ id, input }: { id: string; input: ProductUpdateInput }) =>
      updateProduct(id, input),
    onSuccess: (product) => invalidate(product),
  });
}

export function useDeleteProduct() {
  const queryClient = useQueryClient();
  const invalidate = useInvalidateCatalog();
  return useMutation({
    mutationFn: deleteProduct,
    onSuccess: async (_, id) => {
      // Só inativa: a tela de detalhe ainda montada sai primeiro e remove o próprio cache depois,
      // sem refazer o GET de um produto que não existe mais.
      queryClient.removeQueries({ queryKey: productKeys.detail(id), type: 'inactive' });
      await invalidate();
    },
  });
}
