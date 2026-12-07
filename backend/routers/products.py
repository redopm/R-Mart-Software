from fastapi import APIRouter, Depends, HTTPException, UploadFile, File, Response
from sqlalchemy.orm import Session
from typing import List
import csv
import io
import models, schemas
from database import get_db
from auth import get_current_user, require_active_subscription
from utils.audit import log_activity

router = APIRouter(prefix="/api/products", tags=["Products"])


@router.post("/", response_model=schemas.ProductResponse)
def create_product(
    product: schemas.ProductCreate,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(require_active_subscription),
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
    log_activity(db, current_user, "PRODUCT_CREATED", "Product", db_product.id, f"Created {db_product.name}")
    db.commit()
    db.refresh(db_product)
    return db_product


@router.get("/", response_model=List[schemas.ProductResponse])
def get_products(
    search: str = None,
    category_id: int = None,
    skip: int = 0,
    limit: int = 100,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    query = db.query(models.Product).filter(models.Product.shop_id == current_user.shop_id)

    if search:
        query = query.filter(
            models.Product.name.ilike(f"%{search}%")
            | models.Product.barcode.ilike(f"%{search}%")
            | models.Product.sku.ilike(f"%{search}%")
        )
    if category_id:
        query = query.filter(models.Product.category_id == category_id)

    return query.offset(skip).limit(limit).all()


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
        .filter(models.Product.shop_id == current_user.shop_id, models.Product.barcode == barcode)
        .first()
    )
    if not product:
        raise HTTPException(status_code=404, detail="Product not found in inventory!")
    return product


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
    return product


@router.put("/{product_id}", response_model=schemas.ProductResponse)
def update_product(
    product_id: int,
    product: schemas.ProductCreate,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(require_active_subscription),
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

    log_activity(db, current_user, "PRODUCT_UPDATED", "Product", db_product.id, f"Updated {db_product.name}")
    db.commit()
    db.refresh(db_product)
    return db_product


@router.delete("/{product_id}")
def delete_product(
    product_id: int,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(require_active_subscription),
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
        raise HTTPException(status_code=400, detail="Cannot delete a product that already has sales invoices.")

    log_activity(db, current_user, "PRODUCT_DELETED", "Product", db_product.id, f"Deleted {db_product.name}")
    db.delete(db_product)
    db.commit()
    return {"message": "Product deleted"}


@router.patch("/{product_id}/stock", response_model=schemas.ProductResponse)
def add_stock(
    product_id: int,
    stock: schemas.StockUpdate,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(require_active_subscription),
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
            gst_rate = float(row.get("gst_rate", 5.0) or 5.0)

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
