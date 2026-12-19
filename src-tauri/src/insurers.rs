use rusqlite::Connection;

pub fn ensure_schema(db: &Connection) -> rusqlite::Result<()> {
    db.execute_batch(
        "CREATE TABLE IF NOT EXISTS CiselnikPojistoven (
        Id INTEGER PRIMARY KEY, Nazev TEXT NOT NULL, Klic TEXT NOT NULL UNIQUE
    )",
    )
}

pub fn tariff_owner(db: &Connection, name: &str) -> Result<Option<i64>, String> {
    if name.is_empty() {
        return Ok(None);
    }
    db.query_row(
        "SELECT Id FROM CiselnikPojistoven WHERE Nazev=?1",
        [name],
        |row| row.get(0),
    )
    .map(Some)
    .map_err(|_| "Vyberte pojišťovnu ze seznamu.".to_string())
}

pub fn list(db: &Connection) -> rusqlite::Result<Vec<String>> {
    if !db.table_exists(None, "CiselnikPojistoven")? {
        return Ok(Vec::new());
    }
    let mut statement = db.prepare("SELECT Nazev FROM CiselnikPojistoven")?;
    let rows = statement.query_map([], |row| row.get(0))?;
    rows.collect()
}

pub fn create(db: &mut Connection, input: &str) -> Result<Vec<String>, String> {
    let name = input.split_whitespace().collect::<Vec<_>>().join(" ");
    if name.is_empty() || name.chars().count() > 200 {
        return Err("Zadejte název pojišťovny o délce 1 až 200 znaků.".into());
    }
    let failed = |_: rusqlite::Error| "Pojišťovnu se nepodařilo uložit.".to_string();
    let tx = db.transaction().map_err(failed)?;
    let inserted = tx.execute(
        "INSERT INTO CiselnikPojistoven (Nazev, Klic) VALUES (?1, ?2) ON CONFLICT(Klic) DO NOTHING",
        [&name, &name.to_lowercase()],
    ).map_err(failed)?;
    if inserted == 0 {
        return Err("Pojišťovna s tímto názvem už v seznamu je.".into());
    }
    let names = list(&tx).map_err(failed)?;
    tx.commit().map_err(failed)?;
    Ok(names)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn insurer_names_persist_and_reject_duplicates() {
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join("test.sqlite");
        let mut db = Connection::open(&path).unwrap();
        ensure_schema(&db).unwrap();
        assert!(list(&db).unwrap().is_empty());
        assert!(create(&mut db, "  ").is_err());
        assert_eq!(
            create(&mut db, "  Česká   pojišťovna ").unwrap(),
            ["Česká pojišťovna"]
        );
        assert!(create(&mut db, "ČESKÁ POJIŠŤOVNA").is_err());
        drop(db);
        assert_eq!(
            list(&Connection::open(path).unwrap()).unwrap(),
            ["Česká pojišťovna"]
        );
    }
}
