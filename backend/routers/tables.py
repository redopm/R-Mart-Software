import datetime
import json
from typing import List
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
import models
import schemas
from database import get_db
from auth import require_active_subscription, require_admin, require_pos_access
from utils.audit import log_activity

router = APIRouter(prefix="/api/tables", tags=["Restaurant Tables & KOT"])


def _load_json_list(raw: str) -> list:
    if not raw:
        return []
    try:
        parsed = json.loads(raw)
        return parsed if isinstance(parsed, list) else []
    except Exception:
        return []


def _serialize_table(table: models.RestaurantTable) -> schemas.RestaurantTableResponse:
    raw_items = _load_json_list(table.active_items_json)
    raw_kots = _load_json_list(table.kot_history_json)
    active_items = []
    running_total = 0.0
    pending_kot_count = 0

    for it in raw_items:
        qty = float(it.get("quantity") or 0)
        price = float(it.get("price") or 0)
        sent = float(it.get("sent_to_kitchen_qty") or 0)
        if qty <= 0:
            continue
        running_total += qty * price
        if qty - sent > 0.0001:
            pending_kot_count += 1
        active_items.append(
            schemas.TableOrderItem(
                product_id=int(it["product_id"]),
                name=it.get("name") or "Item",
                quantity=qty,
                unit=it.get("unit") or "pcs",
                price=price,
                gst_rate=float(it.get("gst_rate") if it.get("gst_rate") is not None else 5.0),
                note=it.get("note") or None,
                sent_to_kitchen_qty=sent,
            )
        )

    return schemas.RestaurantTableResponse(
        id=table.id,
        name=table.name,
        area=table.area or "Main Hall",
        capacity=table.capacity or 4,
        status=table.status or "available",
        order_type=table.order_type or "dine_in",
        guest_name=table.guest_name,
        active_items=active_items,
        kot_history=raw_kots,
        running_total=round(running_total, 2),
        pending_kot_count=pending_kot_count,
        opened_at=table.opened_at,
        updated_at=table.updated_at,
    )


def _seed_default_tables(db: Session, shop_id: int) -> None:
    for idx in range(1, 7):
        db.add(
            models.RestaurantTable(
                shop_id=shop_id,
                name=f"T{idx}",
                area="Main Hall",
                capacity=4,
                status="available",
                order_type="dine_in",
                active_items_json="[]",
                kot_history_json="[]",
            )
        )
    db.commit()


def _next_daily_kot_number(db: Session, shop_id: int) -> int:
    today_prefix = datetime.date.today().isoformat()
    today_start = datetime.datetime.combine(datetime.date.today(), datetime.time.min)
    max_kot = 0

    tables = db.query(models.RestaurantTable).filter(models.RestaurantTable.shop_id == shop_id).all()
    for t in tables:
        for k in _load_json_list(t.kot_history_json):
            created = str(k.get("created_at") or "")
            if created.startswith(today_prefix):
                max_kot = max(max_kot, int(k.get("kot_number") or 0))

    sale_kots = (
        db.query(models.Sale.kot_number)
        .filter(
            models.Sale.shop_id == shop_id,
            models.Sale.created_at >= today_start,
            models.Sale.kot_number.isnot(None),
        )
        .all()
    )
    for (sk,) in sale_kots:
        if sk:
            max_kot = max(max_kot, int(sk))

    return max_kot + 1


@router.get("/", response_model=List[schemas.RestaurantTableResponse])
def list_tables(
    db: Session = Depends(get_db),
    current_user: models.User = Depends(require_pos_access),
):
    shop_id = current_user.shop_id
    tables = (
        db.query(models.RestaurantTable)
        .filter(models.RestaurantTable.shop_id == shop_id)
        .order_by(models.RestaurantTable.area.asc(), models.RestaurantTable.id.asc())
        .all()
    )
    if not tables:
        shop = db.query(models.Shop).filter(models.Shop.id == shop_id).first()
        if shop and shop.business_type == "restaurant":
            _seed_default_tables(db, shop_id)
            tables = (
                db.query(models.RestaurantTable)
                .filter(models.RestaurantTable.shop_id == shop_id)
                .order_by(models.RestaurantTable.area.asc(), models.RestaurantTable.id.asc())
                .all()
            )
    return [_serialize_table(t) for t in tables]


@router.post("/", response_model=schemas.RestaurantTableResponse)
def create_table(
    req: schemas.RestaurantTableCreate,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(require_admin),
):
    shop_id = current_user.shop_id
    clean_name = (req.name or "").strip()
    if not clean_name:
        raise HTTPException(status_code=400, detail="Table name is required")

    dup = (
        db.query(models.RestaurantTable)
        .filter(models.RestaurantTable.shop_id == shop_id, models.RestaurantTable.name == clean_name)
        .first()
    )
    if dup:
        raise HTTPException(status_code=400, detail=f"Table '{clean_name}' already exists.")

    tbl = models.RestaurantTable(
        shop_id=shop_id,
        name=clean_name,
        area=(req.area or "Main Hall").strip() or "Main Hall",
        capacity=max(1, int(req.capacity or 4)),
        status="available",
        order_type="dine_in",
        active_items_json="[]",
        kot_history_json="[]",
    )
    db.add(tbl)
    db.flush()
    log_activity(db, current_user, "TABLE_CREATED", "RestaurantTable", tbl.id, f"Created table {tbl.name} ({tbl.area})")
    db.commit()
    db.refresh(tbl)
    return _serialize_table(tbl)


@router.delete("/{table_id}")
def delete_table(
    table_id: int,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(require_admin),
):
    tbl = (
        db.query(models.RestaurantTable)
        .filter(models.RestaurantTable.id == table_id, models.RestaurantTable.shop_id == current_user.shop_id)
        .first()
    )
    if not tbl:
        raise HTTPException(status_code=404, detail="Table not found")
    if tbl.status == "occupied":
        raise HTTPException(status_code=400, detail="Cannot delete an occupied table. Settle or clear its order first.")

    log_activity(db, current_user, "TABLE_DELETED", "RestaurantTable", tbl.id, f"Deleted table {tbl.name}")
    db.delete(tbl)
    db.commit()
    return {"message": "Table deleted"}


@router.put("/{table_id}/order", response_model=schemas.RestaurantTableResponse)
def update_table_order(
    table_id: int,
    req: schemas.TableOrderUpdateRequest,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(require_pos_access),
    _sub: models.User = Depends(require_active_subscription),
):
    shop_id = current_user.shop_id
    tbl = (
        db.query(models.RestaurantTable)
        .filter(models.RestaurantTable.id == table_id, models.RestaurantTable.shop_id == shop_id)
        .first()
    )
    if not tbl:
        raise HTTPException(status_code=404, detail="Table not found")

    prev_sent_by_pid = {}
    for prev in _load_json_list(tbl.active_items_json):
        pid = int(prev.get("product_id") or 0)
        if pid:
            prev_sent_by_pid[pid] = float(prev.get("sent_to_kitchen_qty") or 0.0)

    normalized_items = []
    for item in req.items:
        qty = float(item.quantity or 0)
        if qty <= 0:
            continue
        prod = (
            db.query(models.Product)
            .filter(models.Product.id == item.product_id, models.Product.shop_id == shop_id)
            .first()
        )
        if not prod:
            raise HTTPException(status_code=404, detail=f"Menu item #{item.product_id} not found")

        prior_sent = prev_sent_by_pid.get(prod.id, float(item.sent_to_kitchen_qty or 0.0))
        safe_sent = min(qty, max(0.0, prior_sent))

        normalized_items.append(
            {
                "product_id": prod.id,
                "name": prod.name,
                "quantity": round(qty, 3),
                "unit": prod.unit.value if hasattr(prod.unit, "value") else str(prod.unit or "pcs"),
                "price": float(item.price if item.price is not None else prod.retail_price),
                "gst_rate": float(prod.gst_rate if prod.gst_rate is not None else 5.0),
                "note": (item.note or "").strip() or None,
                "sent_to_kitchen_qty": round(safe_sent, 3),
            }
        )

    tbl.order_type = (req.order_type or "dine_in").strip() or "dine_in"
    tbl.guest_name = (req.guest_name or "").strip() or None
    tbl.active_items_json = json.dumps(normalized_items)

    if normalized_items:
        if tbl.status != "occupied" or not tbl.opened_at:
            tbl.opened_at = datetime.datetime.utcnow()
        tbl.status = "occupied"
    else:
        tbl.status = "available"
        tbl.opened_at = None

    db.commit()
    db.refresh(tbl)
    return _serialize_table(tbl)


@router.post("/{table_id}/kot")
def issue_table_kot(
    table_id: int,
    req: schemas.TableKotRequest = schemas.TableKotRequest(),
    db: Session = Depends(get_db),
    current_user: models.User = Depends(require_pos_access),
    _sub: models.User = Depends(require_active_subscription),
):
    shop_id = current_user.shop_id
    tbl = (
        db.query(models.RestaurantTable)
        .filter(models.RestaurantTable.id == table_id, models.RestaurantTable.shop_id == shop_id)
        .first()
    )
    if not tbl:
        raise HTTPException(status_code=404, detail="Table not found")

    items = _load_json_list(tbl.active_items_json)
    if not items:
        raise HTTPException(status_code=400, detail="Add at least one item before printing KOT.")

    kot_items = []
    for it in items:
        qty = float(it.get("quantity") or 0)
        sent = float(it.get("sent_to_kitchen_qty") or 0)
        delta = qty if req.reprint_all else round(qty - sent, 3)
        if delta > 0.0001:
            kot_items.append(
                {
                    "product_id": it["product_id"],
                    "name": it.get("name") or "Item",
                    "quantity": delta,
                    "unit": it.get("unit") or "pcs",
                    "note": it.get("note") or None,
                }
            )
            it["sent_to_kitchen_qty"] = qty

    if not kot_items:
        raise HTTPException(status_code=400, detail="All items on this table have already been sent to the kitchen.")

    kot_number = _next_daily_kot_number(db, shop_id)
    now_iso = datetime.datetime.utcnow().isoformat() + "Z"
    kot_record = {
        "kot_number": kot_number,
        "table_id": tbl.id,
        "table_name": tbl.name,
        "area": tbl.area or "Main Hall",
        "order_type": tbl.order_type or "dine_in",
        "guest_name": tbl.guest_name,
        "created_at": now_iso,
        "items": kot_items,
    }

    history = _load_json_list(tbl.kot_history_json)
    history.append(kot_record)

    tbl.active_items_json = json.dumps(items)
    tbl.kot_history_json = json.dumps(history)
    log_activity(
        db,
        current_user,
        "KOT_ISSUED",
        "RestaurantTable",
        tbl.id,
        f"KOT #{kot_number} on {tbl.name} ({len(kot_items)} item lines)",
    )
    db.commit()
    return kot_record


@router.post("/{table_id}/clear", response_model=schemas.RestaurantTableResponse)
def clear_table(
    table_id: int,
    settled: bool = False,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(require_pos_access),
):
    tbl = (
        db.query(models.RestaurantTable)
        .filter(models.RestaurantTable.id == table_id, models.RestaurantTable.shop_id == current_user.shop_id)
        .first()
    )
    if not tbl:
        raise HTTPException(status_code=404, detail="Table not found")

    tbl.active_items_json = "[]"
    tbl.kot_history_json = "[]"
    tbl.status = "available"
    tbl.guest_name = None
    tbl.opened_at = None
    action = "TABLE_SETTLED" if settled else "TABLE_CLEARED"
    log_activity(db, current_user, action, "RestaurantTable", tbl.id, f"{action} on {tbl.name}")
    db.commit()
    db.refresh(tbl)
    return _serialize_table(tbl)
