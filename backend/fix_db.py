import sqlite3

def fix():
    conn = sqlite3.connect('chhotashop_local.db')
    c = conn.cursor()
    c.execute("UPDATE products SET unit = 'sack' WHERE unit = 'bag'")
    conn.commit()
    conn.close()
    print("Fixed unit errors in DB")

if __name__ == '__main__':
    fix()
