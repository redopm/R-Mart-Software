import models
from database import SessionLocal
from sqlalchemy.orm import Session

def seed():
    db = SessionLocal()
    products = [
        models.Product(sku="SKU01", barcode="123456789012", name="Premium Basmati Rice 5kg", unit="bag", cost_price=400, mrp=550, retail_price=500, wholesale_price=450, stock_qty=50, min_stock_alert=5, weight=5.0, brand="India Gate"),
        models.Product(sku="SKU02", barcode="123456789013", name="Red Label Tea 250g", unit="pcs", cost_price=120, mrp=150, retail_price=140, wholesale_price=135, stock_qty=100, min_stock_alert=10, weight=0.25, brand="Brooke Bond"),
        models.Product(sku="SKU03", barcode="123456789014", name="Aashirvaad Atta 10kg", unit="bag", cost_price=350, mrp=420, retail_price=400, wholesale_price=380, stock_qty=30, min_stock_alert=5, weight=10.0, brand="Aashirvaad"),
        models.Product(sku="SKU04", barcode="123456789015", name="Maggi 2-Minute Noodles", unit="pcs", cost_price=12, mrp=14, retail_price=14, wholesale_price=13, stock_qty=500, min_stock_alert=50, weight=0.07, brand="Nestle"),
        models.Product(sku="SKU05", barcode="123456789016", name="Amul Taaza Milk 1L", unit="pcs", cost_price=64, mrp=68, retail_price=68, wholesale_price=66, stock_qty=20, min_stock_alert=5, weight=1.0, brand="Amul"),
        models.Product(sku="SKU06", barcode="123456789017", name="Tata Salt 1kg", unit="pcs", cost_price=20, mrp=28, retail_price=25, wholesale_price=24, stock_qty=150, min_stock_alert=20, weight=1.0, brand="Tata"),
        models.Product(sku="SKU07", barcode="123456789018", name="Fortune Sunflower Oil 1L", unit="pcs", cost_price=110, mrp=145, retail_price=130, wholesale_price=125, stock_qty=60, min_stock_alert=10, weight=1.0, brand="Fortune"),
        models.Product(sku="SKU08", barcode="123456789019", name="Surf Excel Matic 2kg", unit="pcs", cost_price=380, mrp=450, retail_price=430, wholesale_price=410, stock_qty=40, min_stock_alert=5, weight=2.0, brand="Surf Excel"),
        models.Product(sku="SKU09", barcode="123456789020", name="Parle-G Gold", unit="pcs", cost_price=8, mrp=10, retail_price=10, wholesale_price=9, stock_qty=300, min_stock_alert=50, weight=0.1, brand="Parle"),
        models.Product(sku="SKU10", barcode="123456789021", name="Dabur Honey 500g", unit="pcs", cost_price=180, mrp=230, retail_price=210, wholesale_price=195, stock_qty=25, min_stock_alert=5, weight=0.5, brand="Dabur"),
    ]
    for p in products:
        existing = db.query(models.Product).filter(models.Product.sku == p.sku).first()
        if not existing:
            db.add(p)
    db.commit()
    db.close()
    print("Seed complete")

if __name__ == '__main__':
    seed()
