import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { motion } from "motion/react";
import { poolsApi } from "@/api/endpoints";
import { Button } from "@/components/ui/button";
import { Input, Select, Textarea } from "@/components/ui/input";
import { useToast } from "@/components/ui/toast";
import { getApiErrorMessage } from "@/lib/utils";
import type { CategoryItem, FulfillmentMode } from "@/types/domain";

export function CommunityNewPage() {
  const navigate = useNavigate();
  const { push } = useToast();

  const [categories, setCategories] = useState<CategoryItem[]>([]);
  const [categorySlug, setCategorySlug] = useState("abarrotes-alimentos");
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [unitLabel, setUnitLabel] = useState("costal 25 kg");
  const [retailPrice, setRetailPrice] = useState("720");
  const [targetPrice, setTargetPrice] = useState("530");
  const [moq, setMoq] = useState("20");
  const [cap, setCap] = useState("40");
  const [packSize, setPackSize] = useState("1");
  const [fulfillmentMode, setFulfillmentMode] = useState<FulfillmentMode>("CONSOLIDATED_SHIPPING");
  const [pickupAddress, setPickupAddress] = useState("Roma Norte, CDMX");
  const [durationDays, setDurationDays] = useState("5");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    void poolsApi.categories().then(setCategories).catch(() => {});
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const created = await poolsApi.createCommunityLead({
        categorySlug,
        title,
        description,
        unitLabel,
        retailReferencePriceMxn: Number(retailPrice),
        targetUnitPriceMxn: Number(targetPrice),
        minQuantityMoq: Number(moq),
        maxQuantityCap: Number(cap),
        packSize: Number(packSize),
        fulfillmentMode,
        pickupAddress,
        durationDays: Number(durationDays),
      });
      push("success", "Propuesta publicada", "Otros comercios ya pueden votarla y comentar.");
      navigate(`/pools/${created.id}`);
    } catch (err) {
      push("error", "No se pudo publicar tu propuesta", getApiErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
      className="mx-auto max-w-2xl space-y-6"
    >
      <header className="space-y-1">
        <h1 className="text-2xl font-bold text-[#18181B]">Proponer compra colectiva</h1>
        <p className="text-sm text-[#57534E]">
          Comparte un precio de mayorista que encontraste para reunir volumen con otros negocios de
          tu zona y atraer a un proveedor verificado.
        </p>
      </header>

      <form
        onSubmit={(e) => void handleSubmit(e)}
        className="rounded-2xl border border-[#E7E4DE] bg-white p-6 space-y-5"
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1">
            <label className="text-xs font-medium text-[#57534E]">Título</label>
            <Input
              required
              minLength={5}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Ej. Café de altura a $190/kg juntando 40 kg"
            />
          </div>
          <div className="space-y-1">
            <label className="text-xs font-medium text-[#57534E]">Categoría</label>
            <Select value={categorySlug} onChange={(e) => setCategorySlug(e.target.value)}>
              {categories.map((c) => (
                <option key={c.slug} value={c.slug}>
                  {c.name}
                </option>
              ))}
            </Select>
          </div>
        </div>

        <div className="space-y-1">
          <label className="text-xs font-medium text-[#57534E]">Detalles de la oferta</label>
          <Textarea
            required
            minLength={10}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Cuenta dónde lo viste, presentación, calidad y cómo se coordinaría la entrega..."
          />
        </div>

        <div className="grid gap-3 sm:grid-cols-3">
          <div className="space-y-1">
            <label className="text-xs font-medium text-[#57534E]">Presentación</label>
            <Input required value={unitLabel} onChange={(e) => setUnitLabel(e.target.value)} />
          </div>
          <div className="space-y-1">
            <label className="text-xs font-medium text-[#57534E]">Precio menudeo (MXN)</label>
            <Input type="number" step="0.01" required value={retailPrice} onChange={(e) => setRetailPrice(e.target.value)} className="font-numeric" />
          </div>
          <div className="space-y-1">
            <label className="text-xs font-medium text-[#57534E]">Precio grupal objetivo</label>
            <Input type="number" step="0.01" required value={targetPrice} onChange={(e) => setTargetPrice(e.target.value)} className="font-numeric" />
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-4">
          <div className="space-y-1">
            <label className="text-xs font-medium text-[#57534E]">Mínimo MOQ</label>
            <Input type="number" min="2" required value={moq} onChange={(e) => setMoq(e.target.value)} className="font-numeric" />
          </div>
          <div className="space-y-1">
            <label className="text-xs font-medium text-[#57534E]">Tope máximo</label>
            <Input type="number" min="2" required value={cap} onChange={(e) => setCap(e.target.value)} className="font-numeric" />
          </div>
          <div className="space-y-1">
            <label className="text-xs font-medium text-[#57534E]">Múltiplo caja</label>
            <Input type="number" min="1" required value={packSize} onChange={(e) => setPackSize(e.target.value)} className="font-numeric" />
          </div>
          <div className="space-y-1">
            <label className="text-xs font-medium text-[#57534E]">Días abierta</label>
            <Input type="number" min="1" max="30" required value={durationDays} onChange={(e) => setDurationDays(e.target.value)} className="font-numeric" />
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <div className="space-y-1">
            <label className="text-xs font-medium text-[#57534E]">Entrega sugerida</label>
            <Select
              value={fulfillmentMode}
              onChange={(e) => setFulfillmentMode(e.target.value as FulfillmentMode)}
            >
              <option value="CONSOLIDATED_SHIPPING">Envío consolidado</option>
              <option value="WAREHOUSE_PICKUP">Retiro en bodega</option>
            </Select>
          </div>
          <div className="space-y-1">
            <label className="text-xs font-medium text-[#57534E]">Zona o punto de encuentro</label>
            <Input required value={pickupAddress} onChange={(e) => setPickupAddress(e.target.value)} />
          </div>
        </div>

        <div className="flex justify-end border-t border-[#F3F1EC] pt-4">
          <Button type="submit" variant="primary" size="lg" disabled={busy}>
            {busy ? "Publicando..." : "Publicar propuesta"}
          </Button>
        </div>
      </form>
    </motion.div>
  );
}
