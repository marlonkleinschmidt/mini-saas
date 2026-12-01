import { zodResolver } from '@hookform/resolvers/zod';
import {
  PRODUCT_STATUSES,
  productInputSchema,
  type ProductDTO,
  type ProductInput,
  type ProductUpdateInput,
} from '@mini-saas/shared';
import { useEffect, useState } from 'react';
import { Controller, useForm, useWatch } from 'react-hook-form';
import { Link, useBlocker, useNavigate } from 'react-router';

import {
  Alert,
  Button,
  buttonVariants,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  Combobox,
  ConfirmDialog,
  FormField,
  Input,
  PriceInput,
  Select,
  Textarea,
  toast,
} from '../../../components/ui';
import { applyApiErrors } from '../../../lib/form';
import { formatNumber } from '../../../lib/format';
import { useCategories, useCreateProduct, useUpdateProduct } from '../hooks/use-products';
import { PRODUCT_STATUS } from '../labels';

import { ProductImageField, type ImageState } from './product-image-field';

import type { z } from 'zod';

type ProductFormValues = z.input<typeof productInputSchema>;

function initialValues(product?: ProductDTO): ProductFormValues {
  return {
    name: product?.name ?? '',
    description: product?.description ?? '',
    // Sem preço o campo fica vazio e o schema mostra "Informe o preço.".
    priceCents: product?.priceCents ?? (null as unknown as number),
    category: product?.category ?? '',
    sku: product?.sku ?? null,
    stock: product?.stock ?? null,
    status: product?.status ?? 'active',
    imageUrl: product?.image?.source === 'external' ? product.image.url : null,
  };
}

function initialImageState(product?: ProductDTO): ImageState {
  return {
    tab: product?.image?.source === 'external' ? 'url' : 'upload',
    uploaded: null,
    keepCurrentUpload: product?.image?.source === 'upload',
  };
}

/** D-07 — campos de imagem do payload conforme a aba escolhida; `{}` mantém a imagem atual. */
function imagePayload(
  image: ImageState,
  imageUrl: string | null | undefined,
): Pick<ProductInput, 'imageFileId' | 'imageUrl'> {
  if (image.tab === 'url') return { imageFileId: null, imageUrl: imageUrl ?? null };
  if (image.uploaded) return { imageFileId: image.uploaded.fileId, imageUrl: null };
  if (image.keepCurrentUpload) return {};
  return { imageFileId: null, imageUrl: null };
}

const emptyToNull = (value: unknown) =>
  typeof value === 'string' && value.trim() === '' ? null : value;

/** §21.3 — formulário de criação/edição (RHF + `productInputSchema` compartilhado). */
export function ProductForm({ product }: { product?: ProductDTO }) {
  const navigate = useNavigate();
  const categories = useCategories();
  const createProduct = useCreateProduct();
  const updateProduct = useUpdateProduct();
  const [image, setImage] = useState<ImageState>(() => initialImageState(product));
  const [uploading, setUploading] = useState(false);
  // Produto salvo: libera a saída e navega para o detalhe (depois do re-render sem bloqueio).
  const [savedId, setSavedId] = useState<string | null>(null);

  const form = useForm<ProductFormValues, unknown, z.output<typeof productInputSchema>>({
    resolver: zodResolver(productInputSchema),
    defaultValues: initialValues(product),
  });
  const { errors, isSubmitting, isDirty } = form.formState;
  const name = useWatch({ control: form.control, name: 'name' });

  const initialImage = initialImageState(product);
  const imageChanged =
    image.uploaded !== null ||
    image.tab !== initialImage.tab ||
    image.keepCurrentUpload !== initialImage.keepCurrentUpload;
  const hasChanges = (isDirty || imageChanged) && savedId === null;

  // Na aba de upload a URL externa não vale (nem é validada): o campo volta a vazio.
  useEffect(() => {
    if (image.tab === 'upload' && form.getValues('imageUrl') !== null) {
      form.setValue('imageUrl', null, { shouldDirty: true });
    }
  }, [image.tab, form]);

  // §21.3 — aviso ao sair com alterações não salvas (navegação interna e fechar/recarregar a aba).
  const blocker = useBlocker(
    ({ currentLocation, nextLocation }) =>
      hasChanges && currentLocation.pathname !== nextLocation.pathname,
  );
  useEffect(() => {
    if (!hasChanges) return;
    const onBeforeUnload = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => window.removeEventListener('beforeunload', onBeforeUnload);
  }, [hasChanges]);

  useEffect(() => {
    if (savedId) void navigate(`/produtos/${savedId}`, { replace: !product });
  }, [savedId, navigate, product]);

  const onSubmit = form.handleSubmit(async (values) => {
    const { imageUrl, imageFileId: _imageFileId, ...fields } = values;
    const payload: ProductInput = { ...fields, ...imagePayload(image, imageUrl) };
    try {
      const saved = product
        ? await updateProduct.mutateAsync({
            id: product.id,
            input: payload satisfies ProductUpdateInput,
          })
        : await createProduct.mutateAsync(payload);
      toast.success('Produto salvo', saved.name);
      setSavedId(saved.id);
    } catch (error) {
      applyApiErrors(form, error);
    }
  });

  const categoryOptions = (categories.data ?? []).map((category) => ({
    value: category.name,
    label: category.name,
    hint: formatNumber(category.count),
  }));
  const cancelTo = product ? `/produtos/${product.id}` : '/produtos';

  return (
    <form noValidate onSubmit={(event) => void onSubmit(event)} className='grid gap-6'>
      <div className='grid gap-6 lg:grid-cols-[minmax(0,1fr)_22rem]'>
        <Card>
          <CardHeader>
            <CardTitle>Informações</CardTitle>
          </CardHeader>
          <CardContent className='grid gap-5 sm:grid-cols-2'>
            <FormField label='Nome' error={errors.name?.message} required className='sm:col-span-2'>
              <Input maxLength={160} autoFocus={!product} {...form.register('name')} />
            </FormField>
            <FormField label='Preço' error={errors.priceCents?.message} required>
              <Controller
                control={form.control}
                name='priceCents'
                render={({ field }) => (
                  <PriceInput
                    ref={field.ref}
                    name={field.name}
                    placeholder='R$ 0,00'
                    value={typeof field.value === 'number' ? field.value : null}
                    onValueChange={field.onChange}
                    onBlur={field.onBlur}
                  />
                )}
              />
            </FormField>
            <FormField
              label='Categoria'
              error={errors.category?.message}
              hint='Escolha uma existente ou digite uma nova.'
              required
            >
              <Controller
                control={form.control}
                name='category'
                render={({ field }) => (
                  <Combobox
                    value={field.value}
                    onValueChange={field.onChange}
                    options={categoryOptions}
                    maxLength={80}
                    placeholder='Ex.: Eletrônicos'
                  />
                )}
              />
            </FormField>
            <FormField label='SKU' error={errors.sku?.message} hint='Opcional. Único na empresa.'>
              <Input
                maxLength={60}
                autoComplete='off'
                {...form.register('sku', { setValueAs: emptyToNull })}
              />
            </FormField>
            <FormField label='Estoque' error={errors.stock?.message} hint='Opcional.'>
              <Input
                type='number'
                inputMode='numeric'
                min={0}
                step={1}
                {...form.register('stock', {
                  setValueAs: (value: unknown) =>
                    value === '' || value === null || value === undefined ? null : Number(value),
                })}
              />
            </FormField>
            <FormField
              label='Descrição'
              error={errors.description?.message}
              hint='Usada na busca e pelo assistente de IA.'
              className='sm:col-span-2'
            >
              <Textarea rows={6} maxLength={5000} {...form.register('description')} />
            </FormField>
          </CardContent>
        </Card>

        <div className='grid content-start gap-6'>
          <Card>
            <CardHeader>
              <CardTitle>Status</CardTitle>
            </CardHeader>
            <CardContent>
              <FormField
                label='Status'
                hideLabel
                error={errors.status?.message}
                hint='Produtos arquivados continuam no catálogo, mas sinalizados como inativos.'
              >
                <Select
                  options={PRODUCT_STATUSES.map((value) => ({
                    value,
                    label: PRODUCT_STATUS[value].label,
                  }))}
                  {...form.register('status')}
                />
              </FormField>
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle>Imagem</CardTitle>
            </CardHeader>
            <CardContent>
              <ProductImageField
                state={image}
                setState={setImage}
                currentUploadUrl={product?.image?.source === 'upload' ? product.image.url : null}
                productName={name}
                onUploadingChange={setUploading}
                urlField={
                  <FormField
                    label='URL da imagem'
                    error={errors.imageUrl?.message}
                    hint='Endereço https de uma imagem pública.'
                  >
                    <Controller
                      control={form.control}
                      name='imageUrl'
                      render={({ field }) => (
                        <Input
                          ref={field.ref}
                          name={field.name}
                          type='url'
                          inputMode='url'
                          placeholder='https://'
                          value={field.value ?? ''}
                          onBlur={field.onBlur}
                          onChange={(event) => field.onChange(emptyToNull(event.target.value))}
                        />
                      )}
                    />
                  </FormField>
                }
              />
            </CardContent>
          </Card>
        </div>
      </div>

      {errors.root?.server && <Alert>{errors.root.server.message}</Alert>}

      <div className='flex flex-col-reverse gap-3 sm:flex-row sm:justify-end'>
        <Link to={cancelTo} className={buttonVariants({ variant: 'secondary' })}>
          Cancelar
        </Link>
        <Button
          type='submit'
          loading={isSubmitting}
          disabled={isSubmitting || uploading}
          title={uploading ? 'Aguarde o envio da imagem' : undefined}
        >
          {product ? 'Salvar alterações' : 'Cadastrar produto'}
        </Button>
      </div>

      <ConfirmDialog
        open={blocker.state === 'blocked'}
        onClose={() => blocker.reset?.()}
        onConfirm={() => blocker.proceed?.()}
        title='Descartar alterações?'
        description='As alterações deste produto ainda não foram salvas e serão perdidas.'
        confirmLabel='Descartar'
        cancelLabel='Continuar editando'
        variant='danger'
      />
    </form>
  );
}
