from fastapi import APIRouter, Depends, HTTPException, Query, UploadFile, File, Response
from sqlalchemy.orm import Session
from typing import List
import csv
import io
import models, schemas
from database import get_db

router = APIRouter(prefix="/api/products", tags=["Products"])

@router.post("/", response_model=schemas.ProductResponse)
def create_product(product: schemas.ProductCreate, db: Session = Depends(get_db)):
    # Check if barcode exists
    if product.barcode:
        existing = db.query(models.Product).filter(models.Product.barcode == product.barcode).first()
        if existing:
            raise HTTPException(status_code=400, detail="Barcode already registered!")
            
    if product.sku:
        existing_sku = db.query(models.Product).filter(models.Product.sku == product.sku).first()
        if existing_sku:
            raise HTTPException(status_code=400, detail="SKU already registered!")
            
    product_data = product.dict(exclude={"composite_components"})
    db_product = models.Product(**product_data)
    db.add(db_product)
    db.flush() # flush to get an ID before committing
    
    if product.is_composite and product.composite_components:
        for comp in product.composite_components:
            child = db.query(models.Product).filter(models.Product.id == comp.child_id).first()
            if not child:
                raise HTTPException(status_code=400, detail=f"Child Product ID {comp.child_id} not found!")
            
            db_comp = models.CompositeItem(
                parent_id=db_product.id,
                child_id=comp.child_id,
                quantity=comp.quantity
            )
            db.add(db_comp)

    db.commit()
    db.refresh(db_product)
    return db_product

@router.get("/", response_model=List[schemas.ProductResponse])
def get_products(
    search: str = None, 
    category_id: int = None, 
    skip: int = 0, 
    limit: int = 100, 
    db: Session = Depends(get_db)
):
    query = db.query(models.Product)
    
    if search:
        query = query.filter(models.Product.name.ilike(f"%{search}%") | models.Product.barcode.ilike(f"%{search}%") | models.Product.sku.ilike(f"%{search}%"))
    if category_id:
        query = query.filter(models.Product.category_id == category_id)
        
    return query.offset(skip).limit(limit).all()

@router.get("/barcode/{barcode}", response_model=schemas.ProductResponse)
def get_product_by_barcode(barcode: str, db: Session = Depends(get_db)):
    product = db.query(models.Product).filter(models.Product.barcode == barcode).first()
    if not product:
        raise HTTPException(status_code=404, detail="Product not found in inventory!")
    return product

@router.get("/{product_id}", response_model=schemas.ProductResponse)
def get_product(product_id: int, db: Session = Depends(get_db)):
    product = db.query(models.Product).filter(models.Product.id == product_id).first()
    if not product:
        raise HTTPException(status_code=404, detail="Product not found!")
    return product

@router.put("/{product_id}", response_model=schemas.ProductResponse)
def update_product(product_id: int, product: schemas.ProductCreate, db: Session = Depends(get_db)):
    db_product = db.query(models.Product).filter(models.Product.id == product_id).first()
    if not db_product:
        raise HTTPException(status_code=404, detail="Product not found!")
        
    product_data = product.dict(exclude={"composite_components"})
    for key, value in product_data.items():
        setattr(db_product, key, value)
        
    # If dealing with composite updates
    if product.is_composite:
        # Delete existing composite mappings and rebuild (easiest way to sync)
        db.query(models.CompositeItem).filter(models.CompositeItem.parent_id == product_id).delete()
        for comp in product.composite_components:
            child = db.query(models.Product).filter(models.Product.id == comp.child_id).first()
            if child:
                db.add(models.CompositeItem(
                    parent_id=product_id,
                    child_id=comp.child_id,
                    quantity=comp.quantity
                ))
    else:
        # If toggled off, ensure to delete historical links
        db.query(models.CompositeItem).filter(models.CompositeItem.parent_id == product_id).delete()
        
    db.commit()
    db.refresh(db_product)
    return db_product

@router.patch("/{product_id}/stock", response_model=schemas.ProductResponse)
def add_stock(product_id: int, stock: schemas.StockUpdate, db: Session = Depends(get_db)):
    product = db.query(models.Product).filter(models.Product.id == product_id).first()
    if not product:
        raise HTTPException(status_code=404, detail="Product not found!")
        
    product.stock_qty += stock.quantity
    db.commit()
    db.refresh(product)
    return product

@router.get("/csv-template", description="Get a starter CSV template for bulk uploads")
def get_csv_template():
    csv_content = "sku,barcode,name,category_id,unit,cost_price,mrp,retail_price,wholesale_price,stock_qty,min_stock_alert,weight,brand\nSKU01,12345678,Premium Basmati Rice,,kg,80.0,110.0,95.0,85.0,100,10,1.0,Tata\nSKU02,,Red Label Tea 250g,,pcs,120.0,150.0,140.0,135.0,50,5,0.25,Brooke Bond"
    return Response(
        content=csv_content, 
        media_type="text/csv", 
        headers={"Content-Disposition": "attachment; filename=inventory_template.csv"}
    )

@router.post("/bulk-upload", description="Bulk upsert products via CSV")
async def bulk_upload_products(file: UploadFile = File(...), db: Session = Depends(get_db)):
    if not file.filename.endswith('.csv'):
        raise HTTPException(status_code=400, detail="Only CSV files are allowed.")
    
    try:
        content = await file.read()
        decoded_content = content.decode('utf-8')
    except UnicodeDecodeError:
        raise HTTPException(status_code=400, detail="File must be UTF-8 encoded.")
        
    csv_reader = csv.DictReader(io.StringIO(decoded_content))
    
    success_count = 0
    errors = []
    
    for row_idx, row in enumerate(csv_reader, start=2): # Row 1 is header
        try:
            sku = row.get('sku', '').strip()
            barcode = row.get('barcode', '').strip()
            name = row.get('name', '').strip()
            
            if not name:
                errors.append(f"Row {row_idx}: Product Name is required.")
                continue
                
            cost_price = float(row.get('cost_price', 0) or 0)
            mrp = float(row.get('mrp', 0) or 0)
            retail_price = float(row.get('retail_price', 0) or 0)
            wholesale_price = float(row.get('wholesale_price', 0) or 0)
            stock_qty = int(float(row.get('stock_qty', 0) or 0))
            min_stock_alert = int(float(row.get('min_stock_alert', 5) or 5))
            weight = float(row.get('weight', 0) or 0) or None
            
            category_id = row.get('category_id', '').strip()
            cat_id = int(category_id) if category_id.isdigit() else None
            
            # Upsert Logic: If sku or barcode exists, update. Else create new.
            existing = None
            if sku:
                existing = db.query(models.Product).filter(models.Product.sku == sku).first()
            if not existing and barcode:
                existing = db.query(models.Product).filter(models.Product.barcode == barcode).first()
                
            if existing:
                existing.name = name
                existing.category_id = cat_id
                existing.brand = row.get('brand', '').strip()
                existing.unit = row.get('unit', 'pcs').strip()
                existing.cost_price = cost_price
                existing.mrp = mrp if mrp > 0 else None
                existing.retail_price = retail_price
                existing.wholesale_price = wholesale_price
                existing.stock_qty = stock_qty
                existing.weight = weight
                existing.min_stock_alert = min_stock_alert
                success_count += 1
                continue
            
            # Create new if no match
            new_product = models.Product(
                sku=sku if sku else None,
                barcode=barcode if barcode else None,
                name=name,
                category_id=cat_id,
                brand=row.get('brand', '').strip(),
                unit=row.get('unit', 'pcs').strip(),
                cost_price=cost_price,
                mrp=mrp if mrp > 0 else None,
                retail_price=retail_price,
                wholesale_price=wholesale_price,
                stock_qty=stock_qty,
                weight=weight,
                min_stock_alert=min_stock_alert
            )
            db.add(new_product)
            success_count += 1
            
        except Exception as e:
            errors.append(f"Row {row_idx}: {str(e)}")
            
    db.commit()
    return {"success_count": success_count, "errors": errors}

