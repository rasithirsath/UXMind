import numpy as np, joblib
from pathlib import Path
from sklearn.ensemble import RandomForestClassifier, IsolationForest
from sklearn.model_selection import train_test_split
from sklearn.metrics import classification_report
rng=np.random.default_rng(42); n=2200
X=np.column_stack([rng.poisson(8,n),rng.poisson(.4,n),rng.gamma(2,20,n),rng.poisson(2,n),rng.poisson(.25,n)])
signal=X[:,1]*1.8+X[:,4]*2+np.maximum(X[:,2]-55,0)/25+np.maximum(X[:,3]-4,0)*.5
y=(signal+rng.normal(0,1.2,n)>4).astype(int)
a,b,c,d=train_test_split(X,y,test_size=.2,random_state=42,stratify=y)
model=RandomForestClassifier(n_estimators=100,max_depth=8,class_weight="balanced",random_state=42,n_jobs=1).fit(a,c)
print(classification_report(d,model.predict(b),zero_division=0))
p=Path("models");p.mkdir(exist_ok=True);joblib.dump(model,p/"friction.joblib")
print("Model saved.")
