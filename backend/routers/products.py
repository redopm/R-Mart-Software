from fastapi import APIRouter, Depends, HTTPException, UploadFile, File, Response
from sqlalchemy.orm import Session
from typing import List, Optional, Tuple
import csv
import io
import re
import requests
import models, schemas
from database import get_db
from auth import get_current_user, require_active_subscription, require_inventory_access
from utils.audit import log_activity
from utils.fmcg_catalog import (
    infer_manufacturer,
    classify_indian_fmcg,
    extract_mrp_from_text,
    generate_auto_sku,
    match_shop_category,
)

router = APIRouter(prefix="/api/products", tags=["Products"])

VALID_UNITS = {u.value for u in models.Unit}


def _parse_quantity_to_unit_weight(qty_str: Optional[str]) -> Tuple[str, Optional[float]]:
    """Parse strings like '500 g', '1.5 kg', '250 ml', '1 L' into valid Unit enum & numeric weight."""
    if not qty_str:
        return "pcs", None
    match = re.search(r"(\d+(?:\.\d+)?)\s*([a-zA-Z]+)", str(qty_str))
    if not match:
        return "pcs", None
    val = float(match.group(1))
    raw_unit = match.group(2).lower()

    if raw_unit in ("kg", "kgs", "kilogram", "kilograms"):
        return "kg", round(val, 3)
    if raw_unit in ("g", "gm", "gms", "gram", "grams"):
        if val >= 1000:
            return "kg", round(val / 1000.0, 3)
        return "gram", round(val, 3)
    if raw_unit in ("l", "ltr", "ltrs", "litre", "litres", "liter", "liters"):
        return "ltr", round(val, 3)
    if raw_unit in ("ml", "millilitre", "milliliter"):
        return "ltr", round(val / 1000.0, 3)
    if raw_unit in ("pack", "packs", "pouch", "sachet"):
        return "pack", None
    if raw_unit in ("box", "boxes"):
        return "box", None
    if raw_unit in ("bag", "bags"):
        return "bag", None
    return "pcs", None


def _upsert_master_catalog(
    db: Session,
    barcode: Optional[str],
    name: Optional[str],
    brand: Optional[str] = None,
    manufacturer: Optional[str] = None,
    unit: Optional[str] = "pcs",
    weight: Optional[float] = None,
    hsn_code: Optional[str] = None,
    gst_rate: Optional[float] = None,
    mrp: Optional[float] = None,
    image_url: Optional[str] = None,
    category_hint: Optional[str] = None,
    source: str = "community",
):
    """Store non-sensitive public barcode metadata in shared MasterBarcodeCatalog."""
    clean_bc = (barcode or "").strip()
    clean_name = (name or "").strip()
    if len(clean_bc) < 6 or not clean_name:
        return

    safe_unit = str(unit.value if hasattr(unit, "value") else unit or "pcs").lower()
    if safe_unit not in VALID_UNITS:
        safe_unit = "pcs"

    try:
        entry = (
            db.query(models.MasterBarcodeCatalog)
            .filter(models.MasterBarcodeCatalog.barcode == clean_bc)
            .first()
        )
        if not entry:
            entry = models.MasterBarcodeCatalog(
                barcode=clean_bc,
                name=clean_name,
                brand=(brand or "").strip() or None,
                manufacturer=(manufacturer or "").strip() or None,
                category_hint=(category_hint or "").strip() or None,
                unit=safe_unit,
                weight=weight,
                hsn_code=(hsn_code or "").strip() or None,
                gst_rate=gst_rate,
                mrp=mrp if (mrp and mrp > 0) else None,
                image_url=(image_url or "").strip() or None,
                source=source,
            )
            db.add(entry)
        else:
            # Only backfill missing optional public metadata
            if not entry.brand and brand:
                entry.brand = brand.strip()
            if not entry.manufacturer and manufacturer:
                entry.manufacturer = manufacturer.strip()
            if not entry.hsn_code and hsn_code:
                entry.hsn_code = hsn_code.strip()
            if entry.gst_rate is None and gst_rate is not None:
                entry.gst_rate = gst_rate
            if entry.mrp is None and mrp and mrp > 0:
                entry.mrp = mrp
            if not entry.image_url and image_url:
                entry.image_url = image_url.strip()
            if entry.weight is None and weight is not None:
                entry.weight = weight
            if not entry.category_hint and category_hint:
                entry.category_hint = category_hint.strip()
    except Exception:
        # Never block a shop product operation if catalog upsert fails
        pass


def _serialize_product_for_role(prod: models.Product, user: models.User) -> schemas.ProductResponse:
    dto = schemas.ProductResponse.model_validate(prod, from_attributes=True)
    if user.role == models.UserRole.CASHIER:
        return dto.model_copy(update={"cost_price": 0.0})
    return dto


@router.post("/", response_model=schemas.ProductResponse)
def create_product(
    product: schemas.ProductCreate,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(require_active_subscription),
    _role: models.User = Depends(require_inventory_access),
):
    shop_id = current_user.shop_id

    if product.barcode:
        existing = (
            db.query(models.Product)
            .filter(models.Product.shop_id == shop_id, models.Product.barcode == product.barcode)
            .first()
        )
        if existing:
            raise HTTPException(status_code=400, detail="Barcode already registered!")

    if product.sku:
        existing_sku = (
            db.query(models.Product)
            .filter(models.Product.shop_id == shop_id, models.Product.sku == product.sku)
            .first()
        )
        if existing_sku:
            raise HTTPException(status_code=400, detail="SKU already registered!")

    if product.category_id:
        cat = (
            db.query(models.Category)
            .filter(models.Category.id == product.category_id, models.Category.shop_id == shop_id)
            .first()
        )
        if not cat:
            raise HTTPException(status_code=404, detail="Category not found!")

    if product.group_id:
        grp = (
            db.query(models.ItemGroup)
            .filter(models.ItemGroup.id == product.group_id, models.ItemGroup.shop_id == shop_id)
            .first()
        )
        if not grp:
            raise HTTPException(status_code=404, detail="Item Group not found!")

    if product.preferred_vendor_id:
        ven = (
            db.query(models.Vendor)
            .filter(models.Vendor.id == product.preferred_vendor_id, models.Vendor.shop_id == shop_id)
            .first()
        )
        if not ven:
            raise HTTPException(status_code=404, detail="Preferred Vendor not found!")

    product_data = product.dict(exclude={"composite_components"})
    db_product = models.Product(**product_data, shop_id=shop_id)
    db.add(db_product)
    db.flush()

    if product.is_composite and product.composite_components:
        for comp in product.composite_components:
            child = (
                db.query(models.Product)
                .filter(models.Product.id == comp.child_id, models.Product.shop_id == shop_id)
                .first()
            )
            if not child:
                raise HTTPException(status_code=404, detail=f"Child Product ID {comp.child_id} not found!")

            db_comp = models.CompositeItem(
                shop_id=shop_id,
                parent_id=db_product.id,
                child_id=comp.child_id,
                quantity=comp.quantity,
            )
            db.add(db_comp)

    db.flush()
    _upsert_master_catalog(
        db,
        barcode=db_product.barcode,
        name=db_product.name,
        brand=db_product.brand,
        manufacturer=db_product.manufacturer,
        unit=db_product.unit,
        weight=db_product.weight,
        hsn_code=db_product.hsn_code,
        gst_rate=db_product.gst_rate,
        mrp=db_product.mrp,
        source="community",
    )
    log_activity(db, current_user, "PRODUCT_CREATED", "Product", db_product.id, f"Created {db_product.name}")
    db.commit()
    db.refresh(db_product)
    return db_product


@router.get("/", response_model=List[schemas.ProductResponse])
def get_products(
    search: str = None,
    category_id: int = None,
    include_inactive: bool = False,
    skip: int = 0,
    limit: int = 100,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    query = db.query(models.Product).filter(models.Product.shop_id == current_user.shop_id)

    if current_user.role == models.UserRole.CASHIER or not include_inactive:
        query = query.filter((models.Product.is_active == True) | (models.Product.is_active.is_(None)))

    if search:
        query = query.filter(
            models.Product.name.ilike(f"%{search}%")
            | models.Product.barcode.ilike(f"%{search}%")
            | models.Product.sku.ilike(f"%{search}%")
            | models.Product.salt_composition.ilike(f"%{search}%")
        )
    if category_id:
        query = query.filter(models.Product.category_id == category_id)

    products = query.offset(skip).limit(limit).all()
    return [_serialize_product_for_role(p, current_user) for p in products]


@router.get("/csv-template", description="Get a starter CSV template for bulk uploads")
def get_csv_template():
    csv_content = (
        "sku,barcode,name,category_id,unit,cost_price,mrp,retail_price,wholesale_price,stock_qty,min_stock_alert,weight,brand,hsn_code,gst_rate\n"
        "SKU01,12345678,Premium Basmati Rice,,kg,80.0,110.0,95.0,85.0,100,10,1.0,Tata,1006,5.0\n"
        "SKU02,,Red Label Tea 250g,,pcs,120.0,150.0,140.0,135.0,50,5,0.25,Brooke Bond,0902,5.0"
    )
    return Response(
        content=csv_content,
        media_type="text/csv",
        headers={"Content-Disposition": "attachment; filename=inventory_template.csv"},
    )


@router.get("/barcode/{barcode}", response_model=schemas.ProductResponse)
def get_product_by_barcode(
    barcode: str,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    product = (
        db.query(models.Product)
        .filter(
            models.Product.shop_id == current_user.shop_id,
            models.Product.barcode == barcode,
            (models.Product.is_active == True) | (models.Product.is_active.is_(None)),
        )
        .first()
    )
    if not product:
        raise HTTPException(status_code=404, detail="Product not found in inventory!")
    return _serialize_product_for_role(product, current_user)


def _ensure_unique_shop_sku(db: Session, shop_id: int, base_sku: str) -> str:
    candidate = base_sku
    suffix = 2
    while (
        db.query(models.Product.id)
        .filter(models.Product.shop_id == shop_id, models.Product.sku == candidate)
        .first()
    ):
        candidate = f"{base_sku}-{suffix}"
        suffix += 1
    return candidate


def _enrich_suggestion(
    db: Session,
    shop_id: int,
    barcode: str,
    name: str,
    brand: Optional[str],
    manufacturer: Optional[str],
    brand_owner: Optional[str],
    unit: str,
    weight: Optional[float],
    hsn_code: Optional[str],
    gst_rate: Optional[float],
    mrp: Optional[float],
    image_url: Optional[str],
    category_hint: Optional[str],
):
    fmcg = classify_indian_fmcg(name=name, brand=brand, category_hint=category_hint)
    resolved_manufacturer = manufacturer or infer_manufacturer(brand=brand, brand_owner=brand_owner, name=name)
    resolved_hsn = hsn_code or fmcg["hsn_code"]
    resolved_gst = gst_rate if gst_rate is not None else fmcg["gst_rate"]
    gst_inferred = bool(gst_rate is None and fmcg["gst_rate"] is not None)
    resolved_mrp = mrp if (mrp is not None and mrp > 0) else extract_mrp_from_text(name)
    suggested_cat_name = fmcg["category_name"] or (category_hint.split(",")[0].strip() if category_hint else None)
    matched_cat_id, matched_cat_name = match_shop_category(db, shop_id, fmcg["category_name"], category_hint)
    if matched_cat_name and not suggested_cat_name:
        suggested_cat_name = matched_cat_name
    base_sku = generate_auto_sku(name=name, brand=brand, barcode=barcode)
    unique_sku = _ensure_unique_shop_sku(db, shop_id, base_sku)

    return {
        "barcode": barcode,
        "sku": unique_sku,
        "name": name,
        "brand": brand,
        "manufacturer": resolved_manufacturer,
        "unit": unit or "pcs",
        "weight": weight,
        "hsn_code": resolved_hsn,
        "gst_rate": resolved_gst,
        "gst_inferred": gst_inferred,
        "mrp": resolved_mrp,
        "image_url": image_url,
        "category_hint": category_hint,
        "matched_category_id": matched_cat_id,
        "suggested_category_name": suggested_cat_name,
    }


@router.get("/lookup-barcode/{barcode}")
def lookup_barcode_smart(
    barcode: str,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(require_inventory_access),
):
    """3-level smart lookup: 1) Current Shop Inventory -> 2) Shared Master Catalog -> 3) OpenFoodFacts."""
    clean = (barcode or "").strip()
    if not clean:
        return {"found": False, "source": "none", "already_in_shop": False, "product": None, "suggestion": {}}

    shop_id = current_user.shop_id

    # Level 1: Current Shop's Inventory (barcode or SKU match)
    shop_product = (
        db.query(models.Product)
        .filter(
            models.Product.shop_id == shop_id,
            (models.Product.barcode == clean) | (models.Product.sku == clean),
        )
        .first()
    )
    if shop_product:
        prod_dict = schemas.ProductResponse.model_validate(shop_product, from_attributes=True).model_dump()
        return {
            "found": True,
            "source": "shop_inventory",
            "already_in_shop": True,
            "product": prod_dict,
            "suggestion": {
                "barcode": shop_product.barcode or clean,
                "sku": shop_product.sku,
                "name": shop_product.name,
                "brand": shop_product.brand,
                "manufacturer": shop_product.manufacturer,
                "unit": shop_product.unit.value if hasattr(shop_product.unit, "value") else shop_product.unit,
                "weight": shop_product.weight,
                "hsn_code": shop_product.hsn_code,
                "gst_rate": shop_product.gst_rate,
                "gst_inferred": False,
                "mrp": shop_product.mrp,
                "matched_category_id": shop_product.category_id,
            },
        }

    # Level 2: Shared Master Catalog (enriched with Indian FMCG HSN/GST/Manufacturer/Category/SKU if blank)
    catalog_item = (
        db.query(models.MasterBarcodeCatalog)
        .filter(models.MasterBarcodeCatalog.barcode == clean)
        .first()
    )
    if catalog_item:
        suggestion = _enrich_suggestion(
            db=db,
            shop_id=shop_id,
            barcode=catalog_item.barcode,
            name=catalog_item.name,
            brand=catalog_item.brand,
            manufacturer=catalog_item.manufacturer,
            brand_owner=None,
            unit=catalog_item.unit or "pcs",
            weight=catalog_item.weight,
            hsn_code=catalog_item.hsn_code,
            gst_rate=catalog_item.gst_rate,
            mrp=catalog_item.mrp,
            image_url=catalog_item.image_url,
            category_hint=catalog_item.category_hint,
        )
        return {
            "found": True,
            "source": "master_catalog",
            "already_in_shop": False,
            "product": None,
            "suggestion": suggestion,
        }

    # Level 3: OpenFoodFacts Public FMCG API (graceful fallback on network error/offline)
    try:
        resp = requests.get(
            f"https://world.openfoodfacts.org/api/v2/product/{clean}.json",
            headers={"User-Agent": "ChhotaShopPOS/1.0"},
            timeout=4,
        )
        if resp.status_code == 200:
            data = resp.json()
            if data.get("status") == 1 and isinstance(data.get("product"), dict):
                p = data["product"]
                name = (
                    p.get("product_name")
                    or p.get("product_name_en")
                    or p.get("generic_name")
                    or ""
                ).strip()
                if name:
                    raw_brands = (p.get("brands") or "").strip()
                    brand = raw_brands.split(",")[0].strip() if raw_brands else None
                    brand_owner = (p.get("brand_owner") or "").strip() or None
                    unit, weight = _parse_quantity_to_unit_weight(p.get("quantity"))
                    image_url = p.get("image_front_small_url") or p.get("image_url") or None
                    category_hint = (p.get("categories") or "").split(",")[0].strip() or None

                    suggestion = _enrich_suggestion(
                        db=db,
                        shop_id=shop_id,
                        barcode=clean,
                        name=name,
                        brand=brand,
                        manufacturer=None,
                        brand_owner=brand_owner,
                        unit=unit,
                        weight=weight,
                        hsn_code=None,
                        gst_rate=None,
                        mrp=None,
                        image_url=image_url,
                        category_hint=category_hint,
                    )

                    _upsert_master_catalog(
                        db,
                        barcode=clean,
                        name=name,
                        brand=brand,
                        manufacturer=suggestion["manufacturer"],
                        unit=unit,
                        weight=weight,
                        hsn_code=suggestion["hsn_code"],
                        gst_rate=suggestion["gst_rate"],
                        mrp=suggestion["mrp"],
                        image_url=image_url,
                        category_hint=category_hint or suggestion["suggested_category_name"],
                        source="openfoodfacts",
                    )
                    db.commit()

                    return {
                        "found": True,
                        "source": "openfoodfacts",
                        "already_in_shop": False,
                        "product": None,
                        "suggestion": suggestion,
                    }
    except Exception:
        pass

    # Level 4: Not Found anywhere
    return {
        "found": False,
        "source": "none",
        "already_in_shop": False,
        "product": None,
        "suggestion": {"barcode": clean},
    }


@router.get("/{product_id}", response_model=schemas.ProductResponse)
def get_product(
    product_id: int,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    product = (
        db.query(models.Product)
        .filter(models.Product.id == product_id, models.Product.shop_id == current_user.shop_id)
        .first()
    )
    if not product:
        raise HTTPException(status_code=404, detail="Product not found!")
    return _serialize_product_for_role(product, current_user)


@router.put("/{product_id}", response_model=schemas.ProductResponse)
def update_product(
    product_id: int,
    product: schemas.ProductCreate,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(require_active_subscription),
    _role: models.User = Depends(require_inventory_access),
):
    shop_id = current_user.shop_id
    db_product = (
        db.query(models.Product)
        .filter(models.Product.id == product_id, models.Product.shop_id == shop_id)
        .first()
    )
    if not db_product:
        raise HTTPException(status_code=404, detail="Product not found!")

    product_data = product.dict(exclude={"composite_components"})
    for key, value in product_data.items():
        setattr(db_product, key, value)

    if product.is_composite:
        db.query(models.CompositeItem).filter(
            models.CompositeItem.parent_id == product_id,
            models.CompositeItem.shop_id == shop_id,
        ).delete()
        for comp in product.composite_components:
            child = (
                db.query(models.Product)
                .filter(models.Product.id == comp.child_id, models.Product.shop_id == shop_id)
                .first()
            )
            if child:
                db.add(
                    models.CompositeItem(
                        shop_id=shop_id,
                        parent_id=product_id,
                        child_id=comp.child_id,
                        quantity=comp.quantity,
                    )
                )
    else:
        db.query(models.CompositeItem).filter(
            models.CompositeItem.parent_id == product_id,
            models.CompositeItem.shop_id == shop_id,
        ).delete()

    _upsert_master_catalog(
        db,
        barcode=db_product.barcode,
        name=db_product.name,
        brand=db_product.brand,
        manufacturer=db_product.manufacturer,
        unit=db_product.unit,
        weight=db_product.weight,
        hsn_code=db_product.hsn_code,
        gst_rate=db_product.gst_rate,
        mrp=db_product.mrp,
        source="community",
    )
    log_activity(db, current_user, "PRODUCT_UPDATED", "Product", db_product.id, f"Updated {db_product.name}")
    db.commit()
    db.refresh(db_product)
    return db_product


@router.delete("/{product_id}")
def delete_product(
    product_id: int,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(require_active_subscription),
    _role: models.User = Depends(require_inventory_access),
):
    shop_id = current_user.shop_id
    db_product = (
        db.query(models.Product)
        .filter(models.Product.id == product_id, models.Product.shop_id == shop_id)
        .first()
    )
    if not db_product:
        raise HTTPException(status_code=404, detail="Product not found!")

    has_sales = db.query(models.SaleItem).filter(models.SaleItem.product_id == product_id).first()
    if has_sales:
        raise HTTPException(
            status_code=400,
            detail="Cannot delete a product that already has sales invoices. Use Archive/Hide instead.",
        )

    log_activity(db, current_user, "PRODUCT_DELETED", "Product", db_product.id, f"Deleted {db_product.name}")
    db.delete(db_product)
    db.commit()
    return {"message": "Product deleted"}


@router.patch("/{product_id}/archive", response_model=schemas.ProductResponse)
def archive_or_restore_product(
    product_id: int,
    req: schemas.ProductArchiveRequest,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(require_active_subscription),
    _role: models.User = Depends(require_inventory_access),
):
    shop_id = current_user.shop_id
    db_product = (
        db.query(models.Product)
        .filter(models.Product.id == product_id, models.Product.shop_id == shop_id)
        .first()
    )
    if not db_product:
        raise HTTPException(status_code=404, detail="Product not found!")

    current_state = True if db_product.is_active is None else bool(db_product.is_active)
    next_state = (not current_state) if req.is_active is None else bool(req.is_active)
    db_product.is_active = next_state

    action = "PRODUCT_RESTORED" if next_state else "PRODUCT_ARCHIVED"
    log_activity(db, current_user, action, "Product", db_product.id, f"{action}: {db_product.name}")
    db.commit()
    db.refresh(db_product)
    return _serialize_product_for_role(db_product, current_user)


@router.patch("/{product_id}/stock", response_model=schemas.ProductResponse)
def add_stock(
    product_id: int,
    stock: schemas.StockUpdate,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(require_active_subscription),
    _role: models.User = Depends(require_inventory_access),
):
    product = (
        db.query(models.Product)
        .filter(models.Product.id == product_id, models.Product.shop_id == current_user.shop_id)
        .first()
    )
    if not product:
        raise HTTPException(status_code=404, detail="Product not found!")

    product.stock_qty = round(float(product.stock_qty or 0.0) + float(stock.quantity), 3)
    db.commit()
    db.refresh(product)
    return product


@router.post("/bulk-upload", description="Bulk upsert products via CSV")
async def bulk_upload_products(
    file: UploadFile = File(...),
    db: Session = Depends(get_db),
    current_user: models.User = Depends(require_active_subscription),
    _role: models.User = Depends(require_inventory_access),
):
    if not file.filename.endswith(".csv"):
        raise HTTPException(status_code=400, detail="Only CSV files are allowed.")

    try:
        content = await file.read()
        decoded_content = content.decode("utf-8")
    except UnicodeDecodeError:
        raise HTTPException(status_code=400, detail="File must be UTF-8 encoded.")

    csv_reader = csv.DictReader(io.StringIO(decoded_content))
    shop_id = current_user.shop_id

    success_count = 0
    errors = []

    for row_idx, row in enumerate(csv_reader, start=2):
        try:
            sku = (row.get("sku") or "").strip()
            barcode = (row.get("barcode") or "").strip()
            name = (row.get("name") or "").strip()

            if not name:
                errors.append(f"Row {row_idx}: Product Name is required.")
                continue

            cost_price = float(row.get("cost_price", 0) or 0)
            mrp = float(row.get("mrp", 0) or 0)
            retail_price = float(row.get("retail_price", 0) or 0)
            wholesale_price = float(row.get("wholesale_price", 0) or 0)
            stock_qty = round(float(row.get("stock_qty", 0) or 0), 3)
            min_stock_alert = round(float(row.get("min_stock_alert", 5) or 5), 3)
            weight = float(row.get("weight", 0) or 0) or None
            hsn_code = (row.get("hsn_code") or "").strip() or None
            raw_gst = (row.get("gst_rate") if row.get("gst_rate") is not None else "").strip()
            gst_rate = float(raw_gst) if raw_gst != "" else 5.0

            category_id = (row.get("category_id") or "").strip()
            cat_id = int(category_id) if category_id.isdigit() else None
            if cat_id:
                cat = (
                    db.query(models.Category)
                    .filter(models.Category.id == cat_id, models.Category.shop_id == shop_id)
                    .first()
                )
                if not cat:
                    cat_id = None

            existing = None
            if sku:
                existing = (
                    db.query(models.Product)
                    .filter(models.Product.shop_id == shop_id, models.Product.sku == sku)
                    .first()
                )
            if not existing and barcode:
                existing = (
                    db.query(models.Product)
                    .filter(models.Product.shop_id == shop_id, models.Product.barcode == barcode)
                    .first()
                )

            if existing:
                existing.name = name
                existing.category_id = cat_id
                existing.brand = (row.get("brand") or "").strip()
                existing.unit = (row.get("unit") or "pcs").strip()
                existing.cost_price = cost_price
                existing.mrp = mrp if mrp > 0 else None
                existing.retail_price = retail_price
                existing.wholesale_price = wholesale_price
                existing.stock_qty = stock_qty
                existing.weight = weight
                existing.min_stock_alert = min_stock_alert
                existing.hsn_code = hsn_code
                existing.gst_rate = gst_rate
                success_count += 1
                continue

            new_product = models.Product(
                shop_id=shop_id,
                sku=sku if sku else None,
                barcode=barcode if barcode else None,
                name=name,
                category_id=cat_id,
                brand=(row.get("brand") or "").strip(),
                unit=(row.get("unit") or "pcs").strip(),
                cost_price=cost_price,
                mrp=mrp if mrp > 0 else None,
                retail_price=retail_price,
                wholesale_price=wholesale_price,
                stock_qty=stock_qty,
                weight=weight,
                min_stock_alert=min_stock_alert,
                hsn_code=hsn_code,
                gst_rate=gst_rate,
            )
            db.add(new_product)
            success_count += 1

        except Exception as e:
            errors.append(f"Row {row_idx}: {str(e)}")

    db.commit()
    return {"success_count": success_count, "errors": errors}
