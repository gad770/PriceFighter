#!/bin/bash
# GUI launcher — opens terminal with PriceFighter
exec gnome-terminal \
  --title="PriceFighter" \
  -- bash -c "/home/gad770/CascadeProjects/PriceFighter/start-app.sh; echo ''; echo 'PriceFighter סגור. לחץ Enter ליציאה.'; read line"
